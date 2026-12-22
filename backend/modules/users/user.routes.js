import express from "express";
import {
  getMyDashboard,
  getMyProfile,
  updateMyProfile,
  updateMyPhoto,
} from "./user.controller.js";
import { authenticate, requirePermission } from "../auth/auth.middleware.js";
import { rateLimitPolicy } from "../../middleware/rateLimit.middleware.js";
import { uploadPublicImage } from "../../config/storage.js";

const router = express.Router();
const profileUpdateLimiter = rateLimitPolicy("profileUpdate");

router.get("/me/dashboard", authenticate, requirePermission("profile:manage_own"), getMyDashboard);
router.get("/me/profile", authenticate, requirePermission("profile:manage_own"), getMyProfile);
router.put("/me/profile", authenticate, requirePermission("profile:manage_own"), profileUpdateLimiter, updateMyProfile);
router.patch("/me/photo", authenticate, requirePermission("profile:manage_own"), profileUpdateLimiter, uploadPublicImage("avatars").single("photo"), updateMyPhoto);

export default router;
