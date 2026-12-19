import express from "express";
import { submitEnquiry, adminGetEnquiries, adminUpdateEnquiry } from "./contact.controller.js";
import { authenticate, requirePermission } from "../auth/auth.middleware.js";
import { rateLimitPolicy } from "../../middleware/rateLimit.middleware.js";

const router = express.Router();

router.post("/", rateLimitPolicy("contactSubmit"), submitEnquiry);
router.get("/admin/all", authenticate, requirePermission("contact:manage"), adminGetEnquiries);
router.patch("/:id", authenticate, requirePermission("contact:manage"), adminUpdateEnquiry);

export default router;
