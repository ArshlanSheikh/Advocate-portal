import * as paymentService from "../services/payment.service.js";
import * as refundService from "../services/refund.service.js";
import { hasPermission } from "../../auth/auth.middleware.js";

const handleError = (res, err, next) => {
  if (err?.status) {
    return res.status(err.status).json({
      success: false,
      message: err.message,
      data: null,
      error: err.errorCode || "PAYMENT_ERROR",
    });
  }
  return next(err);
};

export const createOnlineOrder = async (req, res, next) => {
  try {
    const { amount, currency, serviceType, serviceReferenceId, metadata, remarks } = req.body || {};
    const result = await paymentService.createOnlinePayment({
      userId: req.user.id,
      amount: Number(amount),
      currency,
      serviceType,
      serviceReferenceId,
      metadata,
      remarks,
      recordedBy: req.user.id,
    });

    return res.status(201).json({
      success: true,
      message: "Online payment order created",
      data: result,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const verifyOnline = async (req, res, next) => {
  try {
    const { paymentId, providerOrderId, providerPaymentId, providerSignature } = req.body || {};
    const result = await paymentService.verifyOnlinePayment({
      paymentId: paymentId || null,
      providerOrderId,
      providerPaymentId,
      providerSignature,
      actorUserId: req.user.id,
      canAccessAll: hasPermission(req.user.permissions, "payment:read_all"),
    });

    return res.status(200).json({
      success: true,
      message: result.alreadyProcessed ? "Payment already verified" : "Payment verified successfully",
      data: result,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const webhookHandler = async (req, res, next) => {
  try {
    const signature = req.headers["x-razorpay-signature"];
    const rawBody = req.rawBody || JSON.stringify(req.body || {});
    const result = await paymentService.handleRazorpayWebhook({
      rawBody,
      signature,
      payload: req.body,
    });

    return res.status(200).json({
      success: true,
      message: "Webhook processed",
      data: result,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const recordOffline = async (req, res, next) => {
  try {
    const {
      userId,
      amount,
      currency,
      serviceType,
      serviceReferenceId,
      paymentMethod,
      receivedAt,
      transactionReference,
      remarks,
      metadata,
    } = req.body || {};

    const result = await paymentService.recordOfflinePayment({
      userId,
      amount: Number(amount),
      currency,
      serviceType,
      serviceReferenceId,
      paymentMethod,
      receivedAt: receivedAt || new Date(),
      transactionReference,
      remarks,
      metadata,
      recordedBy: req.user.id,
      actorRole: req.user.role,
      ipAddress: req.ip || "",
    });

    return res.status(201).json({
      success: true,
      message: "Offline payment recorded successfully",
      data: result,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const resumePayment = async (req, res, next) => {
  try {
    const result = await paymentService.resumePendingPayment({
      paymentId: req.params.id,
      actorUserId: req.user.id,
      canAccessAll: hasPermission(req.user.permissions, "payment:read_all"),
    });

    return res.status(200).json({
      success: true,
      message: result.alreadyCompleted
        ? "Payment was already captured and has been finalized"
        : "Pending payment checkout restored",
      data: result,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const cancelPayment = async (req, res, next) => {
  try {
    const result = await paymentService.cancelPendingPayment({
      paymentId: req.params.id,
      actorUserId: req.user.id,
      canAccessAll: hasPermission(req.user.permissions, "payment:read_all"),
    });

    return res.status(200).json({
      success: true,
      message: result.recoveredFromGateway
        ? "Payment was already captured at Razorpay and has been completed"
        : "Payment cancelled",
      data: result,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const getMyPayments = async (req, res, next) => {
  try {
    const data = await paymentService.getUserPaymentHistory({
      userId: req.user.id,
      serviceType: req.query.serviceType,
      paymentStatus: req.query.paymentStatus,
      paymentMethod: req.query.paymentMethod,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      page: req.query.page,
      limit: req.query.limit,
    });

    return res.status(200).json({
      success: true,
      message: "User payment history retrieved",
      data,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const getPayment = async (req, res, next) => {
  try {
    const payment = await paymentService.getPaymentById({
      paymentId: req.params.id,
      actorUserId: req.user.id,
      canAccessAll: hasPermission(req.user.permissions, "payment:read_all"),
    });

    return res.status(200).json({
      success: true,
      message: "Payment details retrieved",
      data: { payment },
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const getPayments = async (req, res, next) => {
  try {
    const data = await paymentService.listPayments({
      userId: req.query.userId,
      serviceType: req.query.serviceType,
      serviceReferenceId: req.query.serviceReferenceId,
      paymentMethod: req.query.paymentMethod,
      paymentStatus: req.query.paymentStatus,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      search: req.query.search,
      page: req.query.page,
      limit: req.query.limit,
    });

    return res.status(200).json({
      success: true,
      message: "Payments retrieved",
      data,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const createRefund = async (req, res, next) => {
  try {
    const { refundAmount, reason, refundMethod, referenceDetails, metadata } = req.body || {};
    const result = await refundService.initiateRefund({
      paymentId: req.params.id,
      refundAmount: Number(refundAmount),
      reason,
      refundMethod,
      referenceDetails,
      requestedBy: req.user.id,
      processedBy: req.user.id,
      actorRole: req.user.role,
      ipAddress: req.ip || "",
      metadata,
    });

    return res.status(201).json({
      success: true,
      message: "Refund processed successfully",
      data: result,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const getPaymentRefunds = async (req, res, next) => {
  try {
    const payment = await paymentService.getPaymentById({
      paymentId: req.params.id,
      actorUserId: req.user.id,
      canAccessAll: hasPermission(req.user.permissions, "payment:read_all"),
    });

    const data = await refundService.getRefundHistory({
      paymentId: payment._id,
      page: req.query.page,
      limit: req.query.limit,
    });

    return res.status(200).json({
      success: true,
      message: "Payment refund history retrieved",
      data,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const getAllRefunds = async (req, res, next) => {
  try {
    const data = await refundService.getRefundHistory({
      userId: req.query.userId,
      serviceType: req.query.serviceType,
      refundStatus: req.query.refundStatus,
      page: req.query.page,
      limit: req.query.limit,
    });

    return res.status(200).json({
      success: true,
      message: "Refund history retrieved",
      data,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const retryCallback = async (req, res, next) => {
  try {
    const result = await paymentService.retryServiceCallback({
      paymentId: req.params.id,
      actorId: req.user.id,
      actorRole: req.user.role,
      ipAddress: req.ip || "",
    });

    return res.status(200).json({
      success: true,
      message: result.delivered ? "Service callback delivered" : "Service callback attempt failed",
      data: result,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};
