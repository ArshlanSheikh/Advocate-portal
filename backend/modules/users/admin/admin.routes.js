import express from "express";
import {
  getAllUsers,
  getPendingRegistrations,
  getUserById,
  approveRegistration,
  rejectRegistration,
  updateUserStatus,
  updateUserRole,
  adminGetAllProfiles,
  adminUpdateDirectoryStatus,
} from "./admin.controller.js";
import { authenticate, requirePermission } from "../../auth/auth.middleware.js";

const router = express.Router();

// Profile & directory moderation endpoints (mounted before `/:id`)
router.get("/profiles", authenticate, requirePermission("profile:read_all"), adminGetAllProfiles);
router.patch(
  "/profiles/:id/directory-status",
  authenticate,
  requirePermission("profile:manage_all"),
  adminUpdateDirectoryStatus
);

// Registration approval & account governance
router.get("/pending", authenticate, requirePermission("user:read_all"), getPendingRegistrations);
router.get("/", authenticate, requirePermission("user:read_all"), getAllUsers);
router.get("/:id", authenticate, requirePermission("user:read_all"), getUserById);
router.patch("/:id/approve", authenticate, requirePermission("user:manage_status"), approveRegistration);
router.patch("/:id/reject", authenticate, requirePermission("user:manage_status"), rejectRegistration);
router.patch("/:id/status", authenticate, requirePermission("user:manage_status"), updateUserStatus);
router.patch("/:id/role", authenticate, requirePermission("user:manage_roles"), updateUserRole);

export default router;
