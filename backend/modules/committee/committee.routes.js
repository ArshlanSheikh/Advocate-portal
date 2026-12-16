import express from "express";
import {
  getPublicCommittee,
  adminGetAllCommittee,
  createCommitteeMember,
  updateCommitteeMember,
  deleteCommitteeMember,
} from "./committee.controller.js";
import { authenticate, requirePermission } from "../auth/auth.middleware.js";
import { uploadPublicImage } from "../../config/storage.js";

const router = express.Router();

router.get("/", getPublicCommittee);
router.get("/admin/all", authenticate, requirePermission("committee:manage"), adminGetAllCommittee);
router.post(
  "/",
  authenticate,
  requirePermission("committee:manage"),
  uploadPublicImage("committee").single("portrait"),
  createCommitteeMember
);
router.put(
  "/:id",
  authenticate,
  requirePermission("committee:manage"),
  uploadPublicImage("committee").single("portrait"),
  updateCommitteeMember
);
router.delete("/:id", authenticate, requirePermission("committee:manage"), deleteCommitteeMember);

export default router;
