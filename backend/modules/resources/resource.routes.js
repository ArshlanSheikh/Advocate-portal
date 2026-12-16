import express from "express";
import {
  getPublicResources,
  adminGetAllResources,
  createResource,
  updateResource,
  deleteResource,
} from "./resource.controller.js";
import { authenticate, requirePermission } from "../auth/auth.middleware.js";

const router = express.Router();

router.get("/", getPublicResources);
router.get("/admin/all", authenticate, requirePermission("resource:manage"), adminGetAllResources);
router.post("/", authenticate, requirePermission("resource:manage"), createResource);
router.put("/:id", authenticate, requirePermission("resource:manage"), updateResource);
router.delete("/:id", authenticate, requirePermission("resource:manage"), deleteResource);

export default router;
