import express from "express";
import {
  getAdminOverview,
  getSiteSettings,
  updateSiteSettings,
  getAuditLogs,
} from "./admin.controller.js";
import { authenticate, requirePermission } from "../auth/auth.middleware.js";

const router = express.Router();

router.get("/overview", authenticate, requirePermission("admin:overview"), getAdminOverview);
router.get("/settings", authenticate, requirePermission("settings:manage"), getSiteSettings);
router.put("/settings", authenticate, requirePermission("settings:manage"), updateSiteSettings);
router.get("/audit-logs", authenticate, requirePermission("audit:read"), getAuditLogs);

export default router;
