import express from "express";
import {
  createOrder,
  verifyPayment,
  handleWebhook,
  getMyPayments,
  getPaymentReceipt,
  adminGetAllPayments,
  adminVerifyOfflinePayment,
  adminRefundPayment,
} from "./payment.controller.js";
import { authenticate, requirePermission } from "../auth/auth.middleware.js";

const router = express.Router();

router.post("/webhook", handleWebhook);

router.get("/me", authenticate, requirePermission("payment:read_own"), getMyPayments);
router.post("/create-order", authenticate, requirePermission("payment:create_own"), createOrder);
router.post("/verify", authenticate, requirePermission("payment:create_own"), verifyPayment);
router.get("/:id/receipt", authenticate, getPaymentReceipt);

router.get("/admin/all", authenticate, requirePermission("payment:read_all"), adminGetAllPayments);
router.post(
  "/:id/verify-offline",
  authenticate,
  requirePermission("payment:verify_offline"),
  adminVerifyOfflinePayment
);
router.post("/:id/refund", authenticate, requirePermission("payment:refund"), adminRefundPayment);

export default router;
