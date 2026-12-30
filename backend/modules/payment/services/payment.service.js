import mongoose from "mongoose";
import Payment, {
  SERVICE_TYPES,
  OFFLINE_PAYMENT_METHODS,
  PAYMENT_STATUSES,
  PAYMENT_METHODS,
} from "../models/payment.model.js";
import * as razorpayService from "./razorpay.service.js";
import { getRefundHistory, initiateRefund } from "./refund.service.js";
import {
  assertPositiveIntegerAmount,
  buildPagination,
  buildPaymentError,
  canTransitionStatus,
  generateUniqueFieldCode,
  getServiceHandler,
  isLegacySandboxIdentifier,
  normalizeServiceRefId,
  registerServiceHandler,
} from "../utils/payment.helper.js";
import { AuditLog } from "../../users/admin/admin.model.js";
import Notification from "../../notifications/notification.model.js";

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(String(id || ""));



const dispatchServiceNotification = async (payment) => {
  const handler = getServiceHandler(payment.serviceType);
  if (!handler) {
    if (payment.callbackStatus !== "NOT_APPLICABLE") {
      await Payment.updateOne(
        { _id: payment._id },
        { $set: { callbackStatus: "NOT_APPLICABLE", callbackError: "" } }
      );
      payment.callbackStatus = "NOT_APPLICABLE";
    }
    return { delivered: true, handlerResult: null };
  }

  try {
    const handlerResult = await handler(payment.toObject ? payment.toObject() : payment);
    await Payment.updateOne(
      { _id: payment._id },
      { $set: { callbackStatus: "DELIVERED", callbackError: "" } }
    );
    payment.callbackStatus = "DELIVERED";
    payment.callbackError = "";
    return { delivered: true, handlerResult };
  } catch (err) {
    // Keep verified payment intact as SUCCESS even if business module callback fails temporarily
    const message = err?.message || "Downstream service callback failed";
    await Payment.updateOne(
      { _id: payment._id },
      { $set: { callbackStatus: "FAILED", callbackError: message } }
    );
    payment.callbackStatus = "FAILED";
    payment.callbackError = message;
    return { delivered: false, handlerResult: null, callbackError: message };
  }
};

const createPaymentUserAlert = async (payment) => {
  try {
    const rupees = (payment.amount / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 });
    await Notification.create({
      userId: payment.userId,
      title: "Payment Confirmed",
      message: `Payment of ${payment.currency} ${rupees} for ${payment.serviceType} confirmed. Receipt: ${payment.receiptNumber}.`,
      type: "system",
      relatedEntityType: "payments",
      relatedEntityId: payment._id.toString(),
    });
  } catch {
    // Financial record remains authoritative even if notification insert fails
  }
};

export const DEFAULT_ONLINE_ORDER_EXPIRY_MS = 15 * 60 * 1000;

export const createOnlinePayment = async ({
  userId,
  amount,
  currency = "INR",
  serviceType,
  serviceReferenceId = null,
  metadata = {},
  remarks = "",
  recordedBy = null,
  expiresInMs = DEFAULT_ONLINE_ORDER_EXPIRY_MS,
}) => {
  if (!isValidObjectId(userId)) {
    throw buildPaymentError(400, "Valid userId is required", ["userId"]);
  }

  const normalizedAmount = assertPositiveIntegerAmount(amount, "amount");
  const normalizedService = String(serviceType || "").trim().toUpperCase();
  if (!SERVICE_TYPES.includes(normalizedService)) {
    throw buildPaymentError(400, "Valid serviceType is required", ["serviceType"]);
  }

  const paymentReference = await generateUniqueFieldCode(Payment, "paymentReference", "PAY");
  const normalizedRef = normalizeServiceRefId(serviceReferenceId);

  const gatewayOrder = await razorpayService.createOrder({
    amount: normalizedAmount,
    currency: String(currency || "INR").toUpperCase(),
    receipt: paymentReference,
    notes: {
      paymentReference,
      serviceType: normalizedService,
      serviceReferenceId: normalizedRef || "",
      userId: String(userId),
    },
  });

  const resolvedExpiryMs = Math.max(5000, Number(expiresInMs) || DEFAULT_ONLINE_ORDER_EXPIRY_MS);
  const expiresAt = new Date(Date.now() + resolvedExpiryMs);

  const payment = await Payment.create({
    paymentReference,
    userId,
    amount: normalizedAmount,
    currency: gatewayOrder.currency,
    serviceType: normalizedService,
    serviceReferenceId: normalizedRef,
    paymentMethod: "ONLINE",
    paymentProvider: "RAZORPAY",
    paymentStatus: "PENDING",
    providerOrderId: gatewayOrder.providerOrderId,
    remarks: String(remarks || "").trim(),
    metadata: metadata && typeof metadata === "object" ? metadata : {},
    recordedBy: recordedBy || userId,
    expiresAt,
    callbackStatus: getServiceHandler(normalizedService) ? "PENDING" : "NOT_APPLICABLE",
  });

  return {
    payment,
    order: {
      provider: "RAZORPAY",
      providerOrderId: gatewayOrder.providerOrderId,
      amount: gatewayOrder.amount,
      currency: gatewayOrder.currency,
      keyId: gatewayOrder.keyId,
    },
  };
};

const finalizeOnlineSuccess = async ({
  payment,
  providerPaymentId,
  providerSignature = null,
  receivedAt = new Date(),
  allowedStatuses = ["PENDING", "FAILED"],
  webhookFingerprint = null,
}) => {
  const duplicateClaim = await Payment.findOne({
    providerPaymentId,
    _id: { $ne: payment._id },
  }).lean();
  if (duplicateClaim) {
    throw buildPaymentError(
      409,
      "This providerPaymentId is already claimed by another payment",
      "DUPLICATE_PROVIDER_PAYMENT"
    );
  }

  const receiptNumber = payment.receiptNumber || (await generateUniqueFieldCode(Payment, "receiptNumber", "REC"));
  const updateOps = {
    $set: {
      paymentStatus: "SUCCESS",
      providerPaymentId,
      ...(providerSignature ? { providerSignature } : {}),
      transactionReference: payment.transactionReference || providerPaymentId,
      receiptNumber,
      receivedAt,
      callbackStatus: getServiceHandler(payment.serviceType) ? "PENDING" : "NOT_APPLICABLE",
    },
  };
  if (webhookFingerprint) {
    updateOps.$addToSet = { webhookEvents: webhookFingerprint };
  }

  const updated = await Payment.findOneAndUpdate(
    { _id: payment._id, paymentStatus: { $in: allowedStatuses } },
    updateOps,
    { new: true }
  );

  if (!updated) {
    const latest = await Payment.findById(payment._id);
    return {
      payment: latest,
      alreadyProcessed: true,
      callbackDelivered: latest?.callbackStatus !== "FAILED",
    };
  }

  const callbackOutcome = await dispatchServiceNotification(updated);
  await createPaymentUserAlert(updated);

  return {
    payment: updated,
    alreadyProcessed: false,
    callbackDelivered: callbackOutcome.delivered,
    handlerResult: callbackOutcome.handlerResult,
    callbackError: callbackOutcome.callbackError || null,
  };
};

/**
 * Checks Razorpay order payments before cancelling/expiring/resuming a PENDING order so
 * a payment captured at the gateway is never dropped or falsely cancelled.
 */
export const reconcilePendingPaymentWithGateway = async (
  payment,
  fetchGatewayPayments = razorpayService.fetchOrderPayments
) => {
  if (
    !payment ||
    payment.paymentMethod !== "ONLINE" ||
    payment.paymentProvider !== "RAZORPAY" ||
    !payment.providerOrderId ||
    isLegacySandboxIdentifier(payment.providerOrderId) ||
    !["PENDING", "FAILED", "CANCELLED"].includes(payment.paymentStatus)
  ) {
    return { reconciledAsSuccess: false, payment };
  }

  const gatewayPayments = await fetchGatewayPayments(payment.providerOrderId);
  const captured = (Array.isArray(gatewayPayments) ? gatewayPayments : []).find(
    (gp) => String(gp?.status || "").toLowerCase() === "captured"
  );

  if (!captured?.id) {
    return { reconciledAsSuccess: false, payment };
  }

  const finalized = await finalizeOnlineSuccess({
    payment,
    providerPaymentId: captured.id,
    receivedAt: captured.created_at ? new Date(captured.created_at * 1000) : new Date(),
    allowedStatuses: ["PENDING", "FAILED", "CANCELLED"],
  });

  return {
    reconciledAsSuccess: true,
    payment: finalized.payment,
    callbackDelivered: finalized.callbackDelivered,
  };
};

export const verifyOnlinePayment = async ({
  paymentId = null,
  providerOrderId,
  providerPaymentId,
  providerSignature,
  actorUserId = null,
  canAccessAll = false,
}) => {
  if (!providerOrderId || !providerPaymentId || !providerSignature) {
    throw buildPaymentError(400, "providerOrderId, providerPaymentId, and providerSignature are required", [
      "providerOrderId",
      "providerPaymentId",
      "providerSignature",
    ]);
  }

  const query = paymentId ? { _id: paymentId } : { providerOrderId };
  const payment = await Payment.findOne(query);
  if (!payment) {
    throw buildPaymentError(404, "Payment record not found", "PAYMENT_NOT_FOUND");
  }

  if (actorUserId && !canAccessAll && payment.userId.toString() !== String(actorUserId)) {
    throw buildPaymentError(403, "You are not authorized to verify this payment", "FORBIDDEN");
  }

  if (payment.paymentProvider !== "RAZORPAY") {
    throw buildPaymentError(400, "Only online Razorpay payments can be verified via gateway signature", "INVALID_PROVIDER");
  }

  if (payment.providerOrderId !== providerOrderId) {
    throw buildPaymentError(400, "Provider order ID mismatch", "ORDER_MISMATCH");
  }

  if (isLegacySandboxIdentifier(payment.providerOrderId)) {
    throw buildPaymentError(
      409,
      "Legacy sandbox payment orders cannot be verified in Live Razorpay mode.",
      "LEGACY_SANDBOX_ORDER"
    );
  }

  // Idempotent return if already completed with the same gateway payment
  if (
    ["SUCCESS", "PARTIALLY_REFUNDED", "REFUNDED"].includes(payment.paymentStatus) &&
    payment.providerPaymentId === providerPaymentId
  ) {
    return { payment, alreadyProcessed: true, callbackDelivered: payment.callbackStatus !== "FAILED" };
  }

  if (!canTransitionStatus(payment.paymentStatus, "SUCCESS")) {
    throw buildPaymentError(409, `Cannot verify payment from status ${payment.paymentStatus}`, "INVALID_STATUS_TRANSITION");
  }

  const sigValid = razorpayService.verifyPaymentSignature({
    orderId: providerOrderId,
    paymentId: providerPaymentId,
    signature: providerSignature,
  });

  if (!sigValid) {
    await Payment.updateOne(
      { _id: payment._id, paymentStatus: "PENDING" },
      { $set: { paymentStatus: "FAILED" } }
    );
    throw buildPaymentError(400, "Razorpay payment signature verification failed", "INVALID_SIGNATURE");
  }

  const finalized = await finalizeOnlineSuccess({
    payment,
    providerPaymentId,
    providerSignature,
    receivedAt: new Date(),
    allowedStatuses: ["PENDING", "FAILED"],
  });

  return finalized;
};

export const handleRazorpayWebhook = async ({ rawBody, signature, payload }) => {
  const sigOk = razorpayService.verifyWebhookSignature({ rawBody, signature });
  if (!sigOk) {
    throw buildPaymentError(400, "Invalid Razorpay webhook signature", "INVALID_WEBHOOK_SIGNATURE");
  }

  const event = String(payload?.event || "").trim();
  const paymentEntity = payload?.payload?.payment?.entity;
  const orderId = paymentEntity?.order_id;
  const gatewayPaymentId = paymentEntity?.id;

  if (!orderId) {
    return { processed: false, reason: "NO_ORDER_ID_IN_EVENT", event };
  }

  const payment = await Payment.findOne({ providerOrderId: orderId });
  if (!payment) {
    return { processed: false, reason: "PAYMENT_NOT_FOUND", orderId, event };
  }

  const eventFingerprint = `${event}:${gatewayPaymentId || orderId}`;
  if (payment.webhookEvents.includes(eventFingerprint)) {
    return { processed: true, idempotentSkip: true, payment };
  }

  if (event === "payment.failed") {
    const updatedFail = await Payment.findOneAndUpdate(
      { _id: payment._id, paymentStatus: "PENDING" },
      {
        $set: {
          paymentStatus: "FAILED",
          remarks: paymentEntity?.error_description || payment.remarks || "Payment failed at gateway",
        },
        $addToSet: { webhookEvents: eventFingerprint },
      },
      { new: true }
    );
    return { processed: true, payment: updatedFail || payment, event };
  }

  if (["payment.captured", "order.paid"].includes(event) && gatewayPaymentId) {
    if (["SUCCESS", "PARTIALLY_REFUNDED", "REFUNDED"].includes(payment.paymentStatus)) {
      await Payment.updateOne(
        { _id: payment._id },
        { $addToSet: { webhookEvents: eventFingerprint } }
      );
      return { processed: true, idempotentSkip: true, payment };
    }

    const finalized = await finalizeOnlineSuccess({
      payment,
      providerPaymentId: gatewayPaymentId,
      receivedAt: paymentEntity?.created_at ? new Date(paymentEntity.created_at * 1000) : new Date(),
      allowedStatuses: ["PENDING", "FAILED", "CANCELLED"],
      webhookFingerprint: eventFingerprint,
    });

    return {
      processed: true,
      idempotentSkip: finalized.alreadyProcessed,
      payment: finalized.payment,
      callbackDelivered: finalized.callbackDelivered,
    };
  }

  return { processed: false, reason: "UNHANDLED_EVENT", event };
};

export const recordOfflinePayment = async ({
  userId,
  amount,
  currency = "INR",
  serviceType,
  serviceReferenceId = null,
  paymentMethod,
  receivedAt = new Date(),
  transactionReference = null,
  remarks = "",
  metadata = {},
  recordedBy,
  actorRole = "ADMIN",
  ipAddress = "",
}) => {
  if (!isValidObjectId(userId)) {
    throw buildPaymentError(400, "Valid userId is required", ["userId"]);
  }
  if (!isValidObjectId(recordedBy)) {
    throw buildPaymentError(400, "Valid recordedBy admin ID is required", ["recordedBy"]);
  }

  const normalizedAmount = assertPositiveIntegerAmount(amount, "amount");
  const normalizedService = String(serviceType || "").trim().toUpperCase();
  if (!SERVICE_TYPES.includes(normalizedService)) {
    throw buildPaymentError(400, "Valid serviceType is required", ["serviceType"]);
  }

  const normalizedMethod = String(paymentMethod || "").trim().toUpperCase();
  if (!OFFLINE_PAYMENT_METHODS.includes(normalizedMethod)) {
    throw buildPaymentError(400, "Offline paymentMethod must be CASH, BANK_TRANSFER, or OTHER", ["paymentMethod"]);
  }

  const parsedDate = new Date(receivedAt);
  if (Number.isNaN(parsedDate.getTime())) {
    throw buildPaymentError(400, "Valid receivedAt date is required", ["receivedAt"]);
  }

  const cleanTxRef = String(transactionReference || "").trim() || null;
  if (normalizedMethod === "BANK_TRANSFER" && !cleanTxRef) {
    throw buildPaymentError(400, "transactionReference is required for BANK_TRANSFER payments", ["transactionReference"]);
  }

  const [paymentReference, receiptNumber] = await Promise.all([
    generateUniqueFieldCode(Payment, "paymentReference", "PAY"),
    generateUniqueFieldCode(Payment, "receiptNumber", "REC"),
  ]);

  const payment = await Payment.create({
    paymentReference,
    userId,
    amount: normalizedAmount,
    currency: String(currency || "INR").toUpperCase(),
    serviceType: normalizedService,
    serviceReferenceId: normalizeServiceRefId(serviceReferenceId),
    paymentMethod: normalizedMethod,
    paymentProvider: "OFFLINE",
    paymentStatus: "SUCCESS",
    providerOrderId: null,
    providerPaymentId: null,
    providerSignature: null,
    transactionReference: cleanTxRef,
    receiptNumber,
    receivedAt: parsedDate,
    remarks: String(remarks || "").trim(),
    metadata: metadata && typeof metadata === "object" ? metadata : {},
    recordedBy,
    callbackStatus: getServiceHandler(normalizedService) ? "PENDING" : "NOT_APPLICABLE",
  });

  await AuditLog.create({
    actorId: recordedBy,
    actorRole,
    action: "PAYMENT_OFFLINE_RECORDED",
    targetCollection: "payments",
    targetId: payment._id.toString(),
    changesSummary: {
      paymentReference: payment.paymentReference,
      serviceType: payment.serviceType,
      serviceReferenceId: payment.serviceReferenceId,
      paymentMethod: payment.paymentMethod,
      amount: payment.amount,
      receivedAt: payment.receivedAt,
    },
    ipAddress,
  });

  const callbackOutcome = await dispatchServiceNotification(payment);
  await createPaymentUserAlert(payment);

  return {
    payment,
    callbackDelivered: callbackOutcome.delivered,
    handlerResult: callbackOutcome.handlerResult,
    callbackError: callbackOutcome.callbackError || null,
  };
};

export const resumePendingPayment = async ({
  paymentId,
  actorUserId,
  canAccessAll = false,
  fetchGatewayPayments = razorpayService.fetchOrderPayments,
}) => {
  if (!isValidObjectId(paymentId)) {
    throw buildPaymentError(400, "Invalid payment ID", ["paymentId"]);
  }

  const payment = await Payment.findById(paymentId);
  if (!payment) {
    throw buildPaymentError(404, "Payment record not found", "PAYMENT_NOT_FOUND");
  }
  if (!canAccessAll && payment.userId.toString() !== String(actorUserId)) {
    throw buildPaymentError(403, "Not authorized to resume this payment", "FORBIDDEN");
  }
  if (payment.paymentMethod !== "ONLINE" || payment.paymentProvider !== "RAZORPAY") {
    throw buildPaymentError(400, "Only online Razorpay payments can be resumed", "INVALID_PROVIDER");
  }

  if (isLegacySandboxIdentifier(payment.providerOrderId)) {
    throw buildPaymentError(
      409,
      "Legacy sandbox payment orders cannot be resumed. Please cancel this pending order and start a new payment.",
      "LEGACY_SANDBOX_ORDER"
    );
  }

  if (["SUCCESS", "PARTIALLY_REFUNDED", "REFUNDED"].includes(payment.paymentStatus)) {
    return {
      alreadyCompleted: true,
      recoveredFromGateway: false,
      payment,
      order: null,
      callbackDelivered: payment.callbackStatus !== "FAILED",
    };
  }

  const rec = await reconcilePendingPaymentWithGateway(payment, fetchGatewayPayments);
  if (rec.reconciledAsSuccess) {
    return {
      alreadyCompleted: true,
      recoveredFromGateway: true,
      payment: rec.payment,
      order: null,
      callbackDelivered: rec.callbackDelivered,
    };
  }

  if (
    payment.paymentStatus === "PENDING" &&
    payment.expiresAt &&
    new Date(payment.expiresAt).getTime() <= Date.now()
  ) {
    await Payment.updateOne(
      { _id: payment._id, paymentStatus: "PENDING" },
      {
        $set: {
          paymentStatus: "FAILED",
          remarks: payment.remarks ? `${payment.remarks} (Expired)` : "Online payment session expired",
        },
      }
    );
    throw buildPaymentError(
      409,
      "Pending payment session has expired. Please start a fresh payment order.",
      "ORDER_EXPIRED"
    );
  }

  if (payment.paymentStatus !== "PENDING") {
    throw buildPaymentError(
      409,
      `Cannot resume payment with status ${payment.paymentStatus}`,
      "INVALID_STATUS_TRANSITION"
    );
  }

  return {
    alreadyCompleted: false,
    recoveredFromGateway: false,
    payment,
    order: razorpayService.getCheckoutConfigForOrder(payment),
    callbackDelivered: false,
  };
};

export const cancelPendingPayment = async ({
  paymentId,
  actorUserId,
  canAccessAll = false,
  fetchGatewayPayments = razorpayService.fetchOrderPayments,
}) => {
  if (!isValidObjectId(paymentId)) {
    throw buildPaymentError(400, "Invalid payment ID", ["paymentId"]);
  }

  const existing = await Payment.findById(paymentId);
  if (!existing) {
    throw buildPaymentError(404, "Payment record not found", "PAYMENT_NOT_FOUND");
  }
  if (!canAccessAll && existing.userId.toString() !== String(actorUserId)) {
    throw buildPaymentError(403, "Not authorized to cancel this payment", "FORBIDDEN");
  }

  const rec = await reconcilePendingPaymentWithGateway(existing, fetchGatewayPayments);
  if (rec.reconciledAsSuccess) {
    return {
      payment: rec.payment,
      cancelled: false,
      recoveredFromGateway: true,
      callbackDelivered: rec.callbackDelivered,
    };
  }

  if (!canTransitionStatus(existing.paymentStatus, "CANCELLED")) {
    throw buildPaymentError(409, `Cannot cancel payment with status ${existing.paymentStatus}`, "INVALID_STATUS_TRANSITION");
  }

  existing.paymentStatus = "CANCELLED";
  await existing.save();
  return {
    payment: existing,
    cancelled: true,
    recoveredFromGateway: false,
    callbackDelivered: false,
  };
};

export const expireStalePendingPayments = async ({
  serviceType,
  serviceReferenceId = null,
  lockWindowMs = DEFAULT_ONLINE_ORDER_EXPIRY_MS,
  fetchGatewayPayments = razorpayService.fetchOrderPayments,
}) => {
  const filter = {
    serviceType: String(serviceType || "").trim().toUpperCase(),
    paymentMethod: "ONLINE",
    paymentStatus: "PENDING",
  };
  if (serviceReferenceId) filter.serviceReferenceId = String(serviceReferenceId);

  const pendingList = await Payment.find(filter);
  const nowMs = Date.now();
  const expired = [];
  const recovered = [];

  for (const p of pendingList) {
    const expiryMs = p.expiresAt
      ? new Date(p.expiresAt).getTime()
      : new Date(p.createdAt).getTime() + lockWindowMs;

    if (expiryMs > nowMs) continue;

    const rec = await reconcilePendingPaymentWithGateway(p, fetchGatewayPayments);
    if (rec.reconciledAsSuccess) {
      recovered.push(rec.payment);
      continue;
    }

    const updated = await Payment.findOneAndUpdate(
      { _id: p._id, paymentStatus: "PENDING" },
      {
        $set: {
          paymentStatus: "FAILED",
          remarks: p.remarks ? `${p.remarks} (Expired)` : "Online payment session expired",
        },
      },
      { new: true }
    );
    if (updated) expired.push(updated);
  }

  return { expired, recovered };
};

export const retryServiceCallback = async ({ paymentId, actorId, actorRole = "ADMIN", ipAddress = "" }) => {
  if (!isValidObjectId(paymentId)) {
    throw buildPaymentError(400, "Invalid payment ID", ["paymentId"]);
  }

  const payment = await Payment.findById(paymentId);
  if (!payment) {
    throw buildPaymentError(404, "Payment record not found", "PAYMENT_NOT_FOUND");
  }
  if (!["SUCCESS", "PARTIALLY_REFUNDED", "REFUNDED"].includes(payment.paymentStatus)) {
    throw buildPaymentError(400, "Only successful payments can trigger service callbacks", "INVALID_STATUS");
  }

  const outcome = await dispatchServiceNotification(payment);

  await AuditLog.create({
    actorId,
    actorRole,
    action: "PAYMENT_CALLBACK_RETRIED",
    targetCollection: "payments",
    targetId: payment._id.toString(),
    changesSummary: {
      serviceType: payment.serviceType,
      delivered: outcome.delivered,
      callbackError: outcome.callbackError || "",
    },
    ipAddress,
  });

  return { payment, ...outcome };
};

export const getPaymentById = async ({
  paymentId,
  actorUserId = null,
  canAccessAll = false,
  allowedServiceTypes = null,
}) => {
  if (!isValidObjectId(paymentId)) {
    throw buildPaymentError(400, "Invalid payment ID", ["paymentId"]);
  }

  const payment = await Payment.findById(paymentId)
    .populate("userId", "fullName email mobile role")
    .populate("recordedBy", "fullName role")
    .lean();

  if (!payment) {
    throw buildPaymentError(404, "Payment record not found", "PAYMENT_NOT_FOUND");
  }

  if (Array.isArray(allowedServiceTypes) && !allowedServiceTypes.includes(payment.serviceType)) {
    throw buildPaymentError(403, "Cross-module access to restricted payment record is forbidden", "FORBIDDEN");
  }

  if (actorUserId && !canAccessAll && payment.userId?._id?.toString() !== String(actorUserId)) {
    throw buildPaymentError(403, "You are not authorized to access this payment record", "FORBIDDEN");
  }

  return payment;
};

const buildPaymentFilter = ({
  userId,
  serviceType,
  serviceReferenceId,
  paymentMethod,
  paymentStatus,
  startDate,
  endDate,
  search,
}) => {
  const filter = {};
  if (userId) filter.userId = userId;
  if (serviceType && String(serviceType).toUpperCase() !== "ALL") {
    const upperType = String(serviceType).toUpperCase();
    if (SERVICE_TYPES.includes(upperType)) filter.serviceType = upperType;
  }
  if (serviceReferenceId) filter.serviceReferenceId = String(serviceReferenceId).trim();
  if (paymentMethod && String(paymentMethod).toUpperCase() !== "ALL") {
    const upperMethod = String(paymentMethod).toUpperCase();
    if (PAYMENT_METHODS.includes(upperMethod)) filter.paymentMethod = upperMethod;
  }
  if (paymentStatus && String(paymentStatus).toUpperCase() !== "ALL") {
    const upperStatus = String(paymentStatus).toUpperCase();
    if (PAYMENT_STATUSES.includes(upperStatus)) filter.paymentStatus = upperStatus;
  }
  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) filter.createdAt.$gte = new Date(startDate);
    if (endDate) filter.createdAt.$lte = new Date(endDate);
  }
  if (search) {
    const q = String(search).trim();
    filter.$or = [
      { paymentReference: { $regex: q, $options: "i" } },
      { receiptNumber: { $regex: q, $options: "i" } },
      { providerOrderId: { $regex: q, $options: "i" } },
      { providerPaymentId: { $regex: q, $options: "i" } },
      { transactionReference: { $regex: q, $options: "i" } },
    ];
  }
  return filter;
};

export const listPayments = async (filters = {}) => {
  const { page, limit, skip } = buildPagination(filters);
  const mongoFilter = buildPaymentFilter(filters);

  const [payments, total] = await Promise.all([
    Payment.find(mongoFilter)
      .populate("userId", "fullName email mobile role")
      .populate("recordedBy", "fullName role")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Payment.countDocuments(mongoFilter),
  ]);

  return {
    payments,
    total,
    page,
    totalPages: Math.ceil(total / limit) || 1,
  };
};

export const getPaymentsByService = async ({
  serviceType,
  serviceReferenceId = null,
  paymentStatus = "ALL",
  paymentMethod = "ALL",
  startDate,
  endDate,
  page,
  limit,
}) => {
  const upperType = String(serviceType || "").trim().toUpperCase();
  if (!SERVICE_TYPES.includes(upperType)) {
    throw buildPaymentError(400, "Valid serviceType is required", ["serviceType"]);
  }

  return listPayments({
    serviceType: upperType,
    serviceReferenceId,
    paymentStatus,
    paymentMethod,
    startDate,
    endDate,
    page,
    limit,
  });
};

export const getUserPaymentHistory = async ({
  userId,
  serviceType = "ALL",
  paymentStatus = "ALL",
  paymentMethod = "ALL",
  startDate,
  endDate,
  page,
  limit,
}) => {
  if (!isValidObjectId(userId)) {
    throw buildPaymentError(400, "Valid userId is required", ["userId"]);
  }

  return listPayments({
    userId,
    serviceType,
    paymentStatus,
    paymentMethod,
    startDate,
    endDate,
    page,
    limit,
  });
};

export { initiateRefund, getRefundHistory, registerServiceHandler };
