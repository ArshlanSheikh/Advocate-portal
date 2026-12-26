import express from "express";
import {
  getMyInstallments,
  getMyMembershipDetails,
  getMyMembershipPayments,
  getMyMemberships,
} from "../controllers/membership.controller.js";
import membershipAdminRoutes from "./membershipAdmin.routes.js";
import membershipPaymentRoutes from "./membershipPayment.routes.js";
import { authenticate, requirePermission } from "../../auth/auth.middleware.js";

const router = express.Router();

// Admin management routes mounted under /api/v1/memberships/admin
router.use("/admin", membershipAdminRoutes);

// Authenticated user self-service membership routes
router.get("/me", authenticate, requirePermission("membership:read_own"), getMyMemberships);
router.get("/me/:id", authenticate, requirePermission("membership:read_own"), getMyMembershipDetails);
router.get("/me/:id/installments", authenticate, requirePermission("membership:read_own"), getMyInstallments);
router.get("/me/:id/payments", authenticate, requirePermission("membership:read_own"), getMyMembershipPayments);

// User installment online payment initiation
router.use("/", membershipPaymentRoutes);

export default router;
