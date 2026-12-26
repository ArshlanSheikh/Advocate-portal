import { paymentService } from "../../payment/index.js";
import UserMembership from "../models/userMembership.model.js";
import MembershipInstallment from "../models/membershipInstallment.model.js";
import { AuditLog } from "../../users/admin/admin.model.js";
import {
  assertPositiveIntegerMonths,
  buildMembershipError,
  isValidObjectId,
} from "../utils/membership.helper.js";
import {
  allocatePaymentToInstallments,
  revertInstallmentsForRefund,
  syncUserMembershipSummary,
  validateRefundInstallmentReversal,
} from "./installment.service.js";

const PENDING_ORDER_LOCK_WINDOW_MS = 30 * 60 * 1000;

let handlerRegistered = false;

export const registerMembershipPaymentCallback = () => {
  if (handlerRegistered) return;
  paymentService.registerServiceHandler("MEMBERSHIP", async (payment) => {
    return allocatePaymentToInstallments(payment);
  });
  handlerRegistered = true;
};

const validatePayableMembership = async ({
  userMembershipId,
  monthsCount,
  actorUserId = null,
  requireOwnership = false,
}) => {
  if (!isValidObjectId(userMembershipId)) {
    throw buildMembershipError(400, "Valid membership enrollment ID is required", ["id"]);
  }

  const parsedMonths = assertPositiveIntegerMonths(monthsCount, "monthsCount");

  await syncUserMembershipSummary({ userMembershipId });
  const um = await UserMembership.findById(userMembershipId);
  if (!um) {
    throw buildMembershipError(404, "UserMembership record not found", "NOT_FOUND");
  }

  if (requireOwnership && um.userId.toString() !== String(actorUserId)) {
    throw buildMembershipError(403, "You are not authorized to access this membership", "FORBIDDEN");
  }

  if (um.isBlocked || um.status === "BLOCKED") {
    throw buildMembershipError(
      403,
      "This membership is currently blocked. Payments are disabled until unblocked by administration.",
      "MEMBERSHIP_BLOCKED"
    );
  }

  if (um.status === "COMPLETED" || um.unpaidMonths <= 0 || um.remainingAmount <= 0) {
    throw buildMembershipError(400, "All installments for this membership are already paid", "ALREADY_COMPLETED");
  }

  if (parsedMonths > um.unpaidMonths) {
    throw buildMembershipError(
      400,
      `Requested ${parsedMonths} month(s) exceeds remaining unpaid installments (${um.unpaidMonths})`,
      "EXCEEDS_UNPAID_MONTHS"
    );
  }

  const monthlyFee = um.membershipSnapshot.monthlyFee;
  const amount = parsedMonths * monthlyFee;

  if (amount > um.remainingAmount) {
    throw buildMembershipError(
      400,
      "Calculated payment amount exceeds remaining membership balance",
      "EXCEEDS_REMAINING_AMOUNT"
    );
  }

  return {
    userMembership: um,
    monthsCount: parsedMonths,
    amount,
  };
};

export const createMembershipOnlinePayment = async ({ userMembershipId, userId, monthsCount }) => {
  const { userMembership, monthsCount: validMonths, amount } = await validatePayableMembership({
    userMembershipId,
    monthsCount,
    actorUserId: userId,
    requireOwnership: true,
  });

  // Prevent concurrent active online orders from competing over the same unpaid installments
  const pendingResult = await paymentService.getPaymentsByService({
    serviceType: "MEMBERSHIP",
    serviceReferenceId: userMembership._id.toString(),
    paymentStatus: "PENDING",
    limit: 20,
  });

  const lockCutoff = Date.now() - PENDING_ORDER_LOCK_WINDOW_MS;
  const activePending = (pendingResult.payments || []).filter(
    (p) => p.paymentMethod === "ONLINE" && new Date(p.createdAt).getTime() >= lockCutoff
  );

  if (activePending.length > 0) {
    throw buildMembershipError(
      409,
      "An active online payment order is already pending for this membership. Complete or cancel it before starting a new payment.",
      "PENDING_PAYMENT_EXISTS"
    );
  }

  const previewSlots = await MembershipInstallment.find({
    userMembershipId: userMembership._id,
    status: { $in: ["UNPAID", "OVERDUE"] },
  })
    .sort({ year: 1, month: 1 })
    .limit(validMonths)
    .select("month year")
    .lean();

  const { payment, order } = await paymentService.createOnlinePayment({
    userId,
    amount,
    currency: "INR",
    serviceType: "MEMBERSHIP",
    serviceReferenceId: userMembership._id.toString(),
    metadata: {
      membershipId: userMembership.membershipId.toString(),
      userMembershipId: userMembership._id.toString(),
      membershipName: userMembership.membershipSnapshot.name,
      monthsCount: validMonths,
      monthlyFee: userMembership.membershipSnapshot.monthlyFee,
      targetMonths: previewSlots.map((s) => `${s.year}-${String(s.month).padStart(2, "0")}`),
    },
    remarks: `${userMembership.membershipSnapshot.name} (${validMonths} month installment)`,
    recordedBy: userId,
  });

  return {
    payment,
    order,
    allocationPreview: previewSlots,
  };
};

export const recordMembershipOfflinePayment = async ({
  userMembershipId,
  monthsCount,
  paymentMethod,
  receivedAt = new Date(),
  transactionReference = null,
  remarks = "",
  adminId,
  actorRole,
  ipAddress = "",
}) => {
  const { userMembership, monthsCount: validMonths, amount } = await validatePayableMembership({
    userMembershipId,
    monthsCount,
    requireOwnership: false,
  });

  const previewSlots = await MembershipInstallment.find({
    userMembershipId: userMembership._id,
    status: { $in: ["UNPAID", "OVERDUE"] },
  })
    .sort({ year: 1, month: 1 })
    .limit(validMonths)
    .select("month year")
    .lean();

  const result = await paymentService.recordOfflinePayment({
    userId: userMembership.userId,
    amount,
    currency: "INR",
    serviceType: "MEMBERSHIP",
    serviceReferenceId: userMembership._id.toString(),
    paymentMethod,
    receivedAt,
    transactionReference,
    remarks: String(remarks || "").trim() || `${userMembership.membershipSnapshot.name} (${validMonths} mo offline)`,
    metadata: {
      membershipId: userMembership.membershipId.toString(),
      userMembershipId: userMembership._id.toString(),
      membershipName: userMembership.membershipSnapshot.name,
      monthsCount: validMonths,
      monthlyFee: userMembership.membershipSnapshot.monthlyFee,
      targetMonths: previewSlots.map((s) => `${s.year}-${String(s.month).padStart(2, "0")}`),
    },
    recordedBy: adminId,
    actorRole,
    ipAddress,
  });

  return {
    payment: result.payment,
    callbackDelivered: result.callbackDelivered,
    allocation: result.handlerResult,
  };
};

export const refundMembershipPayment = async ({
  userMembershipId,
  paymentId,
  refundAmount,
  reason,
  refundMethod,
  referenceDetails = "",
  adminId,
  actorRole,
  ipAddress = "",
}) => {
  if (!isValidObjectId(userMembershipId) || !isValidObjectId(paymentId)) {
    throw buildMembershipError(400, "Valid membership ID and paymentId are required", [
      "userMembershipId",
      "paymentId",
    ]);
  }

  // Strictly scope read & refund eligibility to this UserMembership
  const payment = await paymentService.getPaymentById({
    paymentId,
    canAccessAll: true,
    allowedServiceTypes: ["MEMBERSHIP"],
  });

  if (payment.serviceReferenceId !== String(userMembershipId)) {
    throw buildMembershipError(
      400,
      "This payment does not belong to the selected user membership",
      "MEMBERSHIP_PAYMENT_MISMATCH"
    );
  }

  const parsedRefundAmount = Number(refundAmount);
  const { monthsToRevert } = await validateRefundInstallmentReversal({
    userMembershipId,
    payment,
    refundAmount: parsedRefundAmount,
  });

  const refundResult = await paymentService.initiateRefund({
    paymentId: payment._id,
    refundAmount: parsedRefundAmount,
    reason,
    refundMethod,
    referenceDetails,
    requestedBy: adminId,
    processedBy: adminId,
    actorRole,
    ipAddress,
    metadata: {
      userMembershipId: String(userMembershipId),
      monthsReverted: monthsToRevert,
    },
  });

  const reversal = await revertInstallmentsForRefund({
    userMembershipId,
    paymentId: payment._id,
    monthsToRevert,
  });

  await AuditLog.create({
    actorId: adminId,
    actorRole,
    action: "MEMBERSHIP_REFUND_APPLIED",
    targetCollection: "user_memberships",
    targetId: String(userMembershipId),
    changesSummary: {
      paymentId: payment._id.toString(),
      refundReference: refundResult.refund.refundReference,
      refundAmount: parsedRefundAmount,
      revertedMonths: reversal.revertedInstallments,
      updatedStatus: reversal.userMembership?.status,
    },
    ipAddress,
  });

  return {
    refund: refundResult.refund,
    payment: refundResult.payment,
    userMembership: reversal.userMembership,
    revertedInstallments: reversal.revertedInstallments,
  };
};

export const getPaymentsForUserMembership = async ({
  userMembershipId,
  actorUserId = null,
  requireOwnership = false,
  page,
  limit,
}) => {
  if (!isValidObjectId(userMembershipId)) {
    throw buildMembershipError(400, "Invalid membership ID", ["id"]);
  }

  const um = await UserMembership.findById(userMembershipId).select("userId").lean();
  if (!um) {
    throw buildMembershipError(404, "UserMembership record not found", "NOT_FOUND");
  }
  if (requireOwnership && um.userId.toString() !== String(actorUserId)) {
    throw buildMembershipError(403, "Forbidden membership payment access", "FORBIDDEN");
  }

  return paymentService.getPaymentsByService({
    serviceType: "MEMBERSHIP",
    serviceReferenceId: um._id.toString(),
    page,
    limit,
  });
};
