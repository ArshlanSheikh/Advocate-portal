import express from "express";
import { createOnlineOrder } from "../controllers/membershipPayment.controller.js";
import { validatePayMembership } from "../validators/membership.validator.js";
import { authenticate, requirePermission } from "../../auth/auth.middleware.js";
import { rateLimitPolicy } from "../../../middleware/rateLimit.middleware.js";

const router = express.Router();
const paymentActionLimiter = rateLimitPolicy("paymentAction");

router.post("/:id/pay", authenticate, requirePermission("payment:create_own"), paymentActionLimiter, validatePayMembership, createOnlineOrder);

export default router;
