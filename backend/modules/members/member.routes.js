import express from "express";
import {
  getPublicDirectory,
  getPublicMemberById,
  getMyDashboard,
  getMyProfile,
  updateMyProfile,
  updateMyPhoto,
  adminUpdateDirectoryStatus,
  adminGetAllProfiles,
} from "./member.controller.js";
import { authenticate, requirePermission } from "../auth/auth.middleware.js";
import { rateLimitPolicy } from "../../middleware/rateLimit.middleware.js";
import { uploadPublicImage } from "../../config/storage.js";

const router = express.Router();
const profileUpdateLimiter = rateLimitPolicy("profileUpdate");

// Public Advocate Directory (consented public fields only)
router.get("/directory", getPublicDirectory);
router.get("/directory/:id", getPublicMemberById);

// Authenticated Member Routes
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

// Admin Directory Moderation Routes
router.get("/admin/all", authenticate, requirePermission("profile:read_all"), adminGetAllProfiles);
router.patch(
  "/admin/:id/directory-status",
  authenticate,
  requirePermission("profile:manage_all"),
  adminUpdateDirectoryStatus
);

export default router;
