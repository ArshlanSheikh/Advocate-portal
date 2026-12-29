import express from "express";
import { exportCsv, getAnalytics, getOverview, getPaymentDetails, listPayments } from "../controllers/paymentAdmin.controller.js";
import { authenticate, requirePermission } from "../../auth/auth.middleware.js";

const router = express.Router();

// Dedicated strictly read-only GET endpoints for Admin Payment Dashboard
router.get("/overview", authenticate, requirePermission("payment:read_all"), getOverview);
router.get("/analytics", authenticate, requirePermission("payment:read_all"), getAnalytics);
router.get("/export", authenticate, requirePermission("payment:read_all"), exportCsv);
router.get("/", authenticate, requirePermission("payment:read_all"), listPayments);
router.get("/:id", authenticate, requirePermission("payment:read_all"), getPaymentDetails);

export default router;
