import mongoose from "mongoose";
import { USER_PORTAL_ROLES } from "../../users/user.model.js";
import { OFFLINE_PAYMENT_METHODS } from "../../payment/index.js";

const fail = (res, message, error) =>
  res.status(400).json({
    success: false,
    message,
    data: null,
    error,
  });

export const validateCreateMembershipPlan = (req, res, next) => {
  const { name, applicableRoles, startDate, endDate, monthlyFee, paymentDeadline } = req.body || {};
  const errors = [];

  if (!String(name || "").trim() || String(name).trim().length < 2) errors.push("name");
  if (
    !Array.isArray(applicableRoles) ||
    applicableRoles.length === 0 ||
    !applicableRoles.every((r) => USER_PORTAL_ROLES.includes(String(r).trim().toUpperCase()))
  ) {
    errors.push("applicableRoles");
  }
  if (!startDate || Number.isNaN(new Date(startDate).getTime())) errors.push("startDate");
  if (!endDate || Number.isNaN(new Date(endDate).getTime())) errors.push("endDate");
  if (!Number.isInteger(Number(monthlyFee)) || Number(monthlyFee) <= 0) errors.push("monthlyFee");
  if (paymentDeadline && Number.isNaN(new Date(paymentDeadline).getTime())) {
    errors.push("paymentDeadline");
  }

  if (errors.length > 0) {
    return fail(res, "Invalid membership plan configuration payload", errors);
  }
  return next();
};

export const validateUpdateMembershipPlan = (req, res, next) => {
  const { name, applicableRoles, startDate, endDate, monthlyFee, paymentDeadline } = req.body || {};
  const errors = [];

  if (name !== undefined && String(name).trim().length < 2) errors.push("name");
  if (
    applicableRoles !== undefined &&
    (!Array.isArray(applicableRoles) ||
      applicableRoles.length === 0 ||
      !applicableRoles.every((r) => USER_PORTAL_ROLES.includes(String(r).trim().toUpperCase())))
  ) {
    errors.push("applicableRoles");
  }
  if (startDate !== undefined && Number.isNaN(new Date(startDate).getTime())) errors.push("startDate");
  if (endDate !== undefined && Number.isNaN(new Date(endDate).getTime())) errors.push("endDate");
  if (
    monthlyFee !== undefined &&
    (!Number.isInteger(Number(monthlyFee)) || Number(monthlyFee) <= 0)
  ) {
    errors.push("monthlyFee");
  }
  if (paymentDeadline !== undefined && paymentDeadline !== null && paymentDeadline !== "" && Number.isNaN(new Date(paymentDeadline).getTime())) {
    errors.push("paymentDeadline");
  }

  if (errors.length > 0) {
    return fail(res, "Invalid membership plan update payload", errors);
  }
  return next();
};

export const validatePayMembership = (req, res, next) => {
  const monthsCount = Number(req.body?.monthsCount);
  if (!Number.isInteger(monthsCount) || monthsCount <= 0) {
    return fail(res, "monthsCount must be a positive whole number", ["monthsCount"]);
  }
  return next();
};

export const validateOfflineMembershipPayment = (req, res, next) => {
  const { monthsCount, paymentMethod, transactionReference, receivedAt } = req.body || {};
  const errors = [];

  if (!Number.isInteger(Number(monthsCount)) || Number(monthsCount) <= 0) {
    errors.push("monthsCount");
  }
  const methodUpper = String(paymentMethod || "").trim().toUpperCase();
  if (!OFFLINE_PAYMENT_METHODS.includes(methodUpper)) {
    errors.push("paymentMethod");
  }
  if (methodUpper === "BANK_TRANSFER" && !String(transactionReference || "").trim()) {
    errors.push("transactionReference");
  }
  if (receivedAt !== undefined && Number.isNaN(new Date(receivedAt).getTime())) {
    errors.push("receivedAt");
  }

  if (errors.length > 0) {
    return fail(res, "Invalid offline membership payment payload", errors);
  }
  return next();
};

export const validateMembershipRefund = (req, res, next) => {
  const { paymentId, refundAmount, reason } = req.body || {};
  const errors = [];

  if (!mongoose.Types.ObjectId.isValid(String(paymentId || ""))) errors.push("paymentId");
  if (!Number.isInteger(Number(refundAmount)) || Number(refundAmount) <= 0) errors.push("refundAmount");
  if (!String(reason || "").trim()) errors.push("reason");

  if (errors.length > 0) {
    return fail(res, "Invalid membership refund payload", errors);
  }
  return next();
};
