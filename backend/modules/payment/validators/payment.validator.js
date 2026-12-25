import mongoose from "mongoose";
import { SERVICE_TYPES, OFFLINE_PAYMENT_METHODS } from "../models/payment.model.js";
import { REFUND_METHODS } from "../models/refund.model.js";




const failValidation = (res, message, error) =>
  res.status(400).json({
    success: false,
    message,
    data: null,
    error,
  });

export const validateCreateOnlinePayment = (req, res, next) => {
  const { amount, serviceType, currency } = req.body || {};
  const errors = [];

  if (!Number.isInteger(Number(amount)) || Number(amount) <= 0) {
    errors.push("amount");
  }
  if (!SERVICE_TYPES.includes(String(serviceType || "").trim().toUpperCase())) {
    errors.push("serviceType");
  }
  if (currency !== undefined && String(currency).trim().length !== 3) {
    errors.push("currency");
  }

  if (errors.length > 0) {
    return failValidation(res, "Invalid online payment creation payload", errors);
  }
  return next();
};

export const validateVerifyOnlinePayment = (req, res, next) => {
  const { providerOrderId, providerPaymentId, providerSignature } = req.body || {};
  const missing = [];
  if (!String(providerOrderId || "").trim()) missing.push("providerOrderId");
  if (!String(providerPaymentId || "").trim()) missing.push("providerPaymentId");
  if (!String(providerSignature || "").trim()) missing.push("providerSignature");

  if (missing.length > 0) {
    return failValidation(res, "Payment verification payload is incomplete", missing);
  }
  return next();
};

export const validateRecordOfflinePayment = (req, res, next) => {
  const { userId, amount, serviceType, paymentMethod, receivedAt, transactionReference } = req.body || {};
  const errors = [];

  if (!mongoose.Types.ObjectId.isValid(String(userId || ""))) {
    errors.push("userId");
  }
  if (!Number.isInteger(Number(amount)) || Number(amount) <= 0) {
    errors.push("amount");
  }
  if (!SERVICE_TYPES.includes(String(serviceType || "").trim().toUpperCase())) {
    errors.push("serviceType");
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
    return failValidation(res, "Invalid offline payment payload", errors);
  }
  return next();
};

export const validateInitiateRefund = (req, res, next) => {
  const { refundAmount, reason, refundMethod } = req.body || {};
  const errors = [];

  if (!Number.isInteger(Number(refundAmount)) || Number(refundAmount) <= 0) {
    errors.push("refundAmount");
  }
  if (!String(reason || "").trim()) {
    errors.push("reason");
  }
  if (refundMethod !== undefined && !REFUND_METHODS.includes(String(refundMethod).trim().toUpperCase())) {
    errors.push("refundMethod");
  }

  if (errors.length > 0) {
    return failValidation(res, "Invalid refund request payload", errors);
  }
  return next();
};
