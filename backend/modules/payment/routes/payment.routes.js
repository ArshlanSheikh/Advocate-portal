import express from "express";
import {
  cancelPayment,
  createOnlineOrder,
  createRefund,
  getAllRefunds,
  getMyPayments,
  getPayment,
  getPaymentRefunds,
  getPayments,
  recordOffline,
  resumePayment,
  retryCallback,
  verifyOnline,
  webhookHandler,
} from "../controllers/payment.controller.js";
import {
  validateCreateOnlinePayment,
  validateInitiateRefund,
  validateRecordOfflinePayment,
  validateVerifyOnlinePayment,
} from "../validators/payment.validator.js";
import { authenticate, requirePermission } from "../../auth/auth.middleware.js";
import { rateLimitPolicy } from "../../../middleware/rateLimit.middleware.js";

const router = express.Router();
const paymentActionLimiter = rateLimitPolicy("paymentAction");


// Gateway webhook (authenticated strictly via HMAC signature)
router.post("/webhook", webhookHandler);

// Authenticated user routes
router.get("/me", authenticate, requirePermission("payment:read_own"), getMyPayments);
router.post("/online", authenticate, requirePermission("payment:create_own"), paymentActionLimiter, validateCreateOnlinePayment, createOnlineOrder);
router.post("/verify", authenticate, requirePermission("payment:create_own"), paymentActionLimiter, validateVerifyOnlinePayment, verifyOnline);

// Authorized admin / financial operator routes
router.get("/", authenticate, requirePermission("payment:read_all"), getPayments);
router.post("/offline", authenticate, requirePermission("payment:record_offline"), validateRecordOfflinePayment, recordOffline);
router.get("/admin/refunds", authenticate, requirePermission("payment:read_all"), getAllRefunds);

// Parameterized payment resource routes
router.get("/:id", authenticate, getPayment);
router.post("/:id/resume", authenticate, requirePermission("payment:create_own"), paymentActionLimiter, resumePayment);
router.post("/:id/cancel", authenticate, requirePermission("payment:create_own"), cancelPayment);
router.get("/:id/refunds", authenticate, getPaymentRefunds);
router.post("/:id/refunds", authenticate, requirePermission("payment:refund"), validateInitiateRefund, createRefund);
router.post("/:id/retry-callback", authenticate, requirePermission("payment:record_offline"), retryCallback);





export default router;
