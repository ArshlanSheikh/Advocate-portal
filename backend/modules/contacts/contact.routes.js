import express from "express";
import rateLimit from "express-rate-limit";
import { submitEnquiry, adminGetEnquiries, adminUpdateEnquiry } from "./contact.controller.js";
import { authenticate, requirePermission } from "../auth/auth.middleware.js";

const router = express.Router();

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === "test" ? 200 : 20,
  message: {
    success: false,
    message: "Too many contact requests. Please try again later.",
    data: null,
    error: "RATE_LIMITED",
  },
});

router.post("/", contactLimiter, submitEnquiry);
router.get("/admin/all", authenticate, requirePermission("contact:manage"), adminGetEnquiries);
router.patch("/:id", authenticate, requirePermission("contact:manage"), adminUpdateEnquiry);

export default router;
