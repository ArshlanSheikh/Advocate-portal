import express from "express";
import {
  getPublicGallery,
  adminGetAllGallery,
  createGalleryItem,
  updateGalleryItem,
  deleteGalleryItem,
} from "./gallery.controller.js";
import { authenticate, requirePermission } from "../auth/auth.middleware.js";
import { uploadPublicImage } from "../../config/storage.js";

const router = express.Router();

router.get("/", getPublicGallery);
router.get("/admin/all", authenticate, requirePermission("gallery:manage"), adminGetAllGallery);
router.post(
  "/",
  authenticate,
  requirePermission("gallery:manage"),
  uploadPublicImage("gallery").single("image"),
  createGalleryItem
);
router.put(
  "/:id",
  authenticate,
  requirePermission("gallery:manage"),
  uploadPublicImage("gallery").single("image"),
  updateGalleryItem
);
router.delete("/:id", authenticate, requirePermission("gallery:manage"), deleteGalleryItem);

export default router;
