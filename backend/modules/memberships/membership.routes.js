import express from "express";
import {
  getPublicCategories,
  getMyMembership,
  submitApplication,
  adminGetApplications,
  adminReviewApplication,
  adminCreateCategory,
  adminUpdateCategory,
  adminDeleteCategory,
} from "./membership.controller.js";
import { authenticate, requirePermission } from "../auth/auth.middleware.js";
import { rateLimitPolicy } from "../../middleware/rateLimit.middleware.js";

const router = express.Router();

router.get("/categories", getPublicCategories);

router.get("/me", authenticate, requirePermission("membership:apply_own"), getMyMembership);
router.post("/applications", authenticate, requirePermission("membership:apply_own"), rateLimitPolicy("membershipApply"), submitApplication);

router.get("/admin/applications", authenticate, requirePermission("membership:read_all"), adminGetApplications);
router.patch(
  "/admin/applications/:id/review",
  authenticate,
  requirePermission("membership:approve"),
  adminReviewApplication
);
router.post("/admin/categories", authenticate, requirePermission("membership:manage_categories"), adminCreateCategory);
router.put("/admin/categories/:id", authenticate, requirePermission("membership:manage_categories"), adminUpdateCategory);
router.delete("/admin/categories/:id", authenticate, requirePermission("membership:manage_categories"), adminDeleteCategory);

export default router;
