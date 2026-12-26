import express from "express";
import {
  blockUserMembership,
  createMembershipPlan,
  getAdminDashboard,
  getEnrolledUserDetail,
  getMembershipPlanDetail,
  listEnrolledUsers,
  listMembershipPlans,
  unblockUserMembership,
  updateMembershipPlan,
  updateMembershipPlanStatus,
} from "../controllers/membershipAdmin.controller.js";
import { initiateRefund, recordOfflinePayment } from "../controllers/membershipPayment.controller.js";
import {
  validateCreateMembershipPlan,
  validateMembershipRefund,
  validateOfflineMembershipPayment,
  validateUpdateMembershipPlan,
} from "../validators/membership.validator.js";
import { authenticate, requirePermission } from "../../auth/auth.middleware.js";

const router = express.Router();

// Static admin routes first so /:id never shadows them
router.get("/dashboard", authenticate, requirePermission("membership:read_all"), getAdminDashboard);
router.get("/users", authenticate, requirePermission("membership:read_all"), listEnrolledUsers);
router.get("/users/:id", authenticate, requirePermission("membership:read_all"), getEnrolledUserDetail);

router.get("/", authenticate, requirePermission("membership:read_all"), listMembershipPlans);
router.post("/", authenticate, requirePermission("membership:manage"), validateCreateMembershipPlan, createMembershipPlan);

router.get("/:id", authenticate, requirePermission("membership:read_all"), getMembershipPlanDetail);
router.patch("/:id", authenticate, requirePermission("membership:manage"), validateUpdateMembershipPlan, updateMembershipPlan);
router.patch("/:id/status", authenticate, requirePermission("membership:manage"), updateMembershipPlanStatus);

router.patch("/:id/block", authenticate, requirePermission("membership:block"), blockUserMembership);
router.patch("/:id/unblock", authenticate, requirePermission("membership:block"), unblockUserMembership);
router.post("/:id/offline-payment", authenticate, requirePermission("membership:offline_payment"), validateOfflineMembershipPayment, recordOfflinePayment);
router.post("/:id/refund", authenticate, requirePermission("membership:refund"), validateMembershipRefund, initiateRefund);

export default router;
