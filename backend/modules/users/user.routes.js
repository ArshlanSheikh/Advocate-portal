import express from "express";
import {
  getAllUsers,
  getUserById,
  updateUserStatus,
  updateUserRole,
  getMyDashboard,
  getMyProfile,
  updateMyProfile,
  updateMyPhoto,
  getPublicDirectory,
  getPublicMemberById,
  adminGetAllProfiles,
  adminUpdateDirectoryStatus,
} from "./user.controller.js";
import { authenticate, requirePermission } from "../auth/auth.middleware.js";
import { rateLimitPolicy } from "../../middleware/rateLimit.middleware.js";
import { uploadPublicImage } from "../../config/storage.js";

const router = express.Router();
const profileUpdateLimiter = rateLimitPolicy("profileUpdate");

// Shared authenticated self-service user routes (must precede `/:id`)
router.get("/me/dashboard", authenticate, requirePermission("profile:manage_own"), getMyDashboard);
router.get("/me/profile", authenticate, requirePermission("profile:manage_own"), getMyProfile);
router.put("/me/profile", authenticate, requirePermission("profile:manage_own"), profileUpdateLimiter, updateMyProfile);
router.patch(
  "/me/photo",
  authenticate,
  requirePermission("profile:manage_own"),
  profileUpdateLimiter,
  uploadPublicImage("avatars").single("photo"),
  updateMyPhoto
);

// Public consented profile directory
router.get("/directory", getPublicDirectory);
router.get("/directory/:id", getPublicMemberById);

// Admin user & profile governance routes
router.get("/admin/profiles", authenticate, requirePermission("profile:read_all"), adminGetAllProfiles);
router.patch(
  "/admin/profiles/:id/directory-status",
  authenticate,
  requirePermission("profile:manage_all"),
  adminUpdateDirectoryStatus
);

router.get("/", authenticate, requirePermission("user:read_all"), getAllUsers);
router.get("/:id", authenticate, requirePermission("user:read_all"), getUserById);
router.patch("/:id/status", authenticate, requirePermission("user:manage_status"), updateUserStatus);
router.patch("/:id/role", authenticate, requirePermission("user:manage_roles"), updateUserRole);

// Backward-compatible `/api/v1/members/*` mount sharing the same centralized handlers
export const memberCompatRouter = express.Router();
memberCompatRouter.get("/directory", getPublicDirectory);
memberCompatRouter.get("/directory/:id", getPublicMemberById);
memberCompatRouter.get("/me/dashboard", authenticate, requirePermission("profile:manage_own"), getMyDashboard);
memberCompatRouter.get("/me/profile", authenticate, requirePermission("profile:manage_own"), getMyProfile);
memberCompatRouter.put(
  "/me/profile",
  authenticate,
  requirePermission("profile:manage_own"),
  profileUpdateLimiter,
  updateMyProfile
);
memberCompatRouter.patch(
  "/me/photo",
  authenticate,
  requirePermission("profile:manage_own"),
  profileUpdateLimiter,
  uploadPublicImage("avatars").single("photo"),
  updateMyPhoto
);
memberCompatRouter.get("/admin/all", authenticate, requirePermission("profile:read_all"), adminGetAllProfiles);
memberCompatRouter.patch(
  "/admin/:id/directory-status",
  authenticate,
  requirePermission("profile:manage_all"),
  adminUpdateDirectoryStatus
);

export default router;
