import express from "express";
import {
  getMyDocuments,
  uploadDocument,
  downloadDocument,
  deleteMyDocument,
  adminGetPendingDocuments,
  adminVerifyDocument,
} from "./document.controller.js";
import { authenticate, requirePermission } from "../auth/auth.middleware.js";
import { rateLimitPolicy } from "../../middleware/rateLimit.middleware.js";
import { uploadPrivateDocument } from "../../config/storage.js";

const router = express.Router();

router.get("/me", authenticate, requirePermission("document:manage_own"), getMyDocuments);
router.post(
  "/",
  authenticate,
  requirePermission("document:manage_own"),
  rateLimitPolicy("documentUpload"),
  uploadPrivateDocument.single("file"),
  uploadDocument
);
router.get("/:id/download", authenticate, downloadDocument);
router.delete("/:id", authenticate, requirePermission("document:manage_own"), deleteMyDocument);

router.get("/admin/pending", authenticate, requirePermission("document:verify"), adminGetPendingDocuments);
router.patch("/:id/verify", authenticate, requirePermission("document:verify"), adminVerifyDocument);

export default router;
