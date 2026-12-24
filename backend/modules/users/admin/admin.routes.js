import express from "express";
import {
  getAdminOverview,
  getSiteSettings,
  updateSiteSettings,
  getAuditLogs,
  getAllUsers,
  getRegistrationApplications,
  getRegistrationApplicationById,
  getUserById,
  approveRegistration,
  rejectRegistration,
  updateUserStatus,
  updateUserRole,
  updateUserDetails,
  adminGetAllProfiles,
  adminUpdateDirectoryStatus,
} from "./admin.controller.js";
import { authenticate, requirePermission } from "../../auth/auth.middleware.js";

const router = express.Router();

// Platform-wide admin governance endpoints (mounted before `/:id`)
router.get("/overview", authenticate, requirePermission("admin:overview"), getAdminOverview);
router.get("/settings", authenticate, requirePermission("settings:manage"), getSiteSettings);
router.put("/settings", authenticate, requirePermission("settings:manage"), updateSiteSettings);
router.get("/audit-logs", authenticate, requirePermission("audit:read"), getAuditLogs);

// Profile & directory moderation endpoints (mounted before `/:id`)
router.get("/profiles", authenticate, requirePermission("profile:read_all"), adminGetAllProfiles);
router.patch("/profiles/:id/directory-status", authenticate, requirePermission("profile:manage_all"), adminUpdateDirectoryStatus);

// User registration application workflow (Admin -> Applications -> User Registration Applications)
router.get("/applications", authenticate, requirePermission("user:read_all"), getRegistrationApplications);
router.get("/applications/:id", authenticate, requirePermission("user:read_all"), getRegistrationApplicationById);
router.patch("/applications/:id/approve", authenticate, requirePermission("user:manage_status"), approveRegistration);
router.patch("/applications/:id/reject", authenticate, requirePermission("user:manage_status"), rejectRegistration);

// Approved user governance (Admin -> Users)
router.get("/", authenticate, requirePermission("user:read_all"), getAllUsers);
router.get("/:id", authenticate, requirePermission("user:read_all"), getUserById);
router.put("/:id", authenticate, requirePermission("profile:manage_all"), updateUserDetails);
router.patch("/:id/status", authenticate, requirePermission("user:manage_status"), updateUserStatus);
router.patch("/:id/role", authenticate, requirePermission("user:manage_roles"), updateUserRole);

export default router;
