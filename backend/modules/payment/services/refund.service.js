import mongoose from "mongoose";
import Payment from "../models/payment.model.js";
import Refund, { REFUND_METHODS } from "../models/refund.model.js";
import * as razorpayService from "./razorpay.service.js";
import {
  assertPositiveIntegerAmount,
  buildPagination,
  buildPaymentError,
  generateUniqueFieldCode,
  isLegacySandboxIdentifier,
} from "../utils/payment.helper.js";
import { AuditLog } from "../../users/admin/admin.model.js";

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(String(id || ""));

/**
 * Executes a full or partial refund against an eligible payment.
 * Refund eligibility must already be validated by the originating business module before calling.
 * Preserves Payment.amount untouched and atomically increments Payment.refundedAmount.
 */
export const initiateRefund = async ({
  paymentId,
  refundAmount,
  reason,
  refundMethod = null,
  referenceDetails = "",
  requestedBy,
  processedBy = null,
  actorRole = "ADMIN",
  ipAddress = "",
  metadata = {},
}) => {
  if (!isValidObjectId(paymentId)) {
    throw buildPaymentError(400, "Valid paymentId is required", ["paymentId"]);
  }
  if (!isValidObjectId(requestedBy)) {
    throw buildPaymentError(400, "Valid requestedBy user ID is required", ["requestedBy"]);
  }
  if (!String(reason || "").trim()) {
    throw buildPaymentError(400, "Refund reason is required", ["reason"]);
  }

  const normalizedRefundAmount = assertPositiveIntegerAmount(refundAmount, "refundAmount");
  const payment = await Payment.findById(paymentId);
  if (!payment) {
    throw buildPaymentError(404, "Payment record not found", "PAYMENT_NOT_FOUND");
  }

  if (!["SUCCESS", "PARTIALLY_REFUNDED"].includes(payment.paymentStatus)) {
    throw buildPaymentError(
      400,
      `Payments in ${payment.paymentStatus} status cannot be refunded`,
      "INVALID_PAYMENT_STATE"
    );
  }

  const remainingRefundable = payment.amount - payment.refundedAmount;
  if (normalizedRefundAmount > remainingRefundable) {
    throw buildPaymentError(
      400,
      `Refund amount (${normalizedRefundAmount}) exceeds remaining refundable balance (${remainingRefundable})`,
      "EXCEEDS_REFUNDABLE_BALANCE"
    );
  }

  const isOnlineGatewayPayment = payment.paymentProvider === "RAZORPAY";
  let resolvedMethod = refundMethod ? String(refundMethod).trim().toUpperCase() : null;

  if (isOnlineGatewayPayment) {
    if (
      isLegacySandboxIdentifier(payment.providerPaymentId) ||
      isLegacySandboxIdentifier(payment.providerOrderId)
    ) {
      throw buildPaymentError(
        409,
        "Legacy sandbox transactions cannot be refunded through the Live Razorpay API.",
        "LEGACY_SANDBOX_PAYMENT"
      );
    }
    resolvedMethod = resolvedMethod || "RAZORPAY";
    if (resolvedMethod !== "RAZORPAY") {
      throw buildPaymentError(400, "Online Razorpay payments must be refunded via RAZORPAY", ["refundMethod"]);
    }
  } else {
    resolvedMethod = resolvedMethod || (REFUND_METHODS.includes(payment.paymentMethod) ? payment.paymentMethod : "CASH");
    if (resolvedMethod === "RAZORPAY") {
      throw buildPaymentError(400, "Cannot issue a RAZORPAY refund for an OFFLINE payment", ["refundMethod"]);
    }
    if (!REFUND_METHODS.includes(resolvedMethod)) {
      throw buildPaymentError(400, "Invalid offline refundMethod", ["refundMethod"]);
    }
    if (!String(referenceDetails || "").trim()) {
      throw buildPaymentError(400, "referenceDetails is required for offline refunds", ["referenceDetails"]);
    }
  }

  const refundReference = await generateUniqueFieldCode(Refund, "refundReference", "RFD");
  const actorProcessor = processedBy || requestedBy;

  // Atomically reserve refundable amount first so concurrent partial refunds cannot over-refund
  const reservedPayment = await Payment.findOneAndUpdate(
    {
      _id: payment._id,
      paymentStatus: { $in: ["SUCCESS", "PARTIALLY_REFUNDED"] },
      $expr: { $lte: [{ $add: ["$refundedAmount", normalizedRefundAmount] }, "$amount"] },
    },
    [
      {
        $set: {
          refundedAmount: { $add: ["$refundedAmount", normalizedRefundAmount] },
          paymentStatus: {
            $cond: [
              { $gte: [{ $add: ["$refundedAmount", normalizedRefundAmount] }, "$amount"] },
              "REFUNDED",
              "PARTIALLY_REFUNDED",
            ],
          },
        },
      },
    ],
    { new: true }
  );
  const nextPaymentStatus = reservedPayment?.paymentStatus;

  if (!reservedPayment) {
    throw buildPaymentError(
      409,
      "Concurrent refund exceeded refundable payment balance or payment status changed",
      "REFUND_CONFLICT"
    );
  }

  let gatewayResult = { providerRefundId: null, status: "PROCESSED" };
  try {
    if (isOnlineGatewayPayment) {
      gatewayResult = await razorpayService.createRefund({
        providerPaymentId: payment.providerPaymentId,
        refundAmount: normalizedRefundAmount,
        notes: {
          refundReference,
          paymentReference: payment.paymentReference,
          reason: String(reason).trim(),
        },
      });
    }
  } catch (err) {
    // Roll back reservation if gateway rejects refund request
    const revertedTotal = reservedPayment.refundedAmount - normalizedRefundAmount;
    await Payment.updateOne(
      { _id: payment._id },
      {
        $inc: { refundedAmount: -normalizedRefundAmount },
        $set: { paymentStatus: revertedTotal > 0 ? "PARTIALLY_REFUNDED" : "SUCCESS" },
      }
    );
    throw buildPaymentError(502, `Gateway refund failed: ${err.message}`, "GATEWAY_REFUND_FAILED");
  }

  const refund = await Refund.create({
    refundReference,
    paymentId: payment._id,
    userId: payment.userId,
    serviceType: payment.serviceType,
    serviceReferenceId: payment.serviceReferenceId,
    refundAmount: normalizedRefundAmount,
    currency: payment.currency,
    refundMethod: resolvedMethod,
    refundStatus: gatewayResult.status,
    providerRefundId: gatewayResult.providerRefundId,
    reason: String(reason).trim(),
    referenceDetails: String(referenceDetails || "").trim(),
    requestedBy,
    processedBy: actorProcessor,
    processedAt: new Date(),
    metadata: metadata && typeof metadata === "object" ? metadata : {},
  });

  await AuditLog.create({
    actorId: actorProcessor,
    actorRole,
    action: "PAYMENT_REFUND_PROCESSED",
    targetCollection: "refunds",
    targetId: refund._id.toString(),
    changesSummary: {
      paymentId: payment._id.toString(),
      paymentReference: payment.paymentReference,
      refundReference: refund.refundReference,
      refundAmount: normalizedRefundAmount,
      refundMethod: resolvedMethod,
      paymentStatus: nextPaymentStatus,
    },
    ipAddress,
  });

  return { refund, payment: reservedPayment };
};

export const getRefundHistory = async ({
  paymentId = null,
  userId = null,
  serviceType = null,
  refundStatus = null,
  page,
  limit,
} = {}) => {
  const { page: p, limit: l, skip } = buildPagination({ page, limit });
  const filter = {};
  if (paymentId) filter.paymentId = paymentId;
  if (userId) filter.userId = userId;
  if (serviceType && String(serviceType).toUpperCase() !== "ALL") {
    filter.serviceType = String(serviceType).toUpperCase();
  }
  if (refundStatus && String(refundStatus).toUpperCase() !== "ALL") {
    filter.refundStatus = String(refundStatus).toUpperCase();
  }

  const [refunds, total] = await Promise.all([
    Refund.find(filter)
      .populate("requestedBy", "fullName role")
      .populate("processedBy", "fullName role")
      .populate("paymentId", "paymentReference amount refundedAmount serviceType paymentMethod")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(l)
      .lean(),
    Refund.countDocuments(filter),
  ]);

  return {
    refunds,
    total,
    page: p,
    totalPages: Math.ceil(total / l) || 1,
  };
};
