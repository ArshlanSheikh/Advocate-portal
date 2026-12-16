import express from "express";
import {
  getPublicNotices,
  getPublicNoticeById,
  adminGetAllNotices,
  createNotice,
  updateNotice,
  updateNoticeStatus,
  deleteNotice,
} from "./notice.controller.js";
import { authenticate, requirePermission } from "../auth/auth.middleware.js";
import { uploadNoticeAttachment } from "../../config/storage.js";

const router = express.Router();

router.get("/", getPublicNotices);
router.get("/admin/all", authenticate, requirePermission("notice:manage"), adminGetAllNotices);
router.get("/:id", getPublicNoticeById);

router.post(
  "/",
  authenticate,
  requirePermission("notice:manage"),
  uploadNoticeAttachment.single("attachment"),
  createNotice
);
router.put(
  "/:id",
  authenticate,
  requirePermission("notice:manage"),
  uploadNoticeAttachment.single("attachment"),
  updateNotice
);
router.patch("/:id/status", authenticate, requirePermission("notice:manage"), updateNoticeStatus);
router.delete("/:id", authenticate, requirePermission("notice:manage"), deleteNotice);

export default router;
