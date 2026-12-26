import * as membershipPaymentService from "../services/membershipPayment.service.js";

membershipPaymentService.registerMembershipPaymentCallback();

const handleError = (res, err, next) => {
  if (err?.status) {
    return res.status(err.status).json({
      success: false,
      message: err.message,
      data: null,
      error: err.errorCode || "MEMBERSHIP_PAYMENT_ERROR",
    });
  }
  return next(err);
};

export const createOnlineOrder = async (req, res, next) => {
  try {
    const result = await membershipPaymentService.createMembershipOnlinePayment({
      userMembershipId: req.params.id,
      userId: req.user.id,
      monthsCount: Number(req.body?.monthsCount),
    });

    return res.status(201).json({
      success: true,
      message: "Membership payment order created",
      data: result,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const recordOfflinePayment = async (req, res, next) => {
  try {
    const { monthsCount, paymentMethod, receivedAt, transactionReference, remarks } = req.body || {};
    const result = await membershipPaymentService.recordMembershipOfflinePayment({
      userMembershipId: req.params.id,
      monthsCount: Number(monthsCount),
      paymentMethod,
      receivedAt: receivedAt || new Date(),
      transactionReference: transactionReference ?? null,
      remarks,
      adminId: req.user.id,
      actorRole: req.user.role,
      ipAddress: req.ip || "",
    });

    return res.status(201).json({
      success: true,
      message: "Offline membership payment recorded and allocated",
      data: result,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const initiateRefund = async (req, res, next) => {
  try {
    const { paymentId, refundAmount, reason, refundMethod, referenceDetails } = req.body || {};
    const result = await membershipPaymentService.refundMembershipPayment({
      userMembershipId: req.params.id,
      paymentId,
      refundAmount: Number(refundAmount),
      reason,
      refundMethod,
      referenceDetails,
      adminId: req.user.id,
      actorRole: req.user.role,
      ipAddress: req.ip || "",
    });

    return res.status(201).json({
      success: true,
      message: "Membership refund processed and installments updated",
      data: result,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};
