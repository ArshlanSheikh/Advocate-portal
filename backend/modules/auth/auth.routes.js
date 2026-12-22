import { Router } from "express";
import {
  requestRegistrationOtp,
  verifyRegistrationOtp,
  register,
  login,
  adminLogin,
  refresh,
  logout,
  requestPasswordResetOtp,
  verifyPasswordResetOtp,
  resetPasswordWithOtp,
  getMe,
  getActiveSessions,
  revokeSession,
} from "./auth.controller.js";
import { authenticate } from "./auth.middleware.js";
import { rateLimitPolicy } from "../../middleware/rateLimit.middleware.js";

const router = Router();
const authLimiter = rateLimitPolicy("auth");

router.post("/register/request-otp", authLimiter, requestRegistrationOtp);
router.post("/register/verify-otp", authLimiter, verifyRegistrationOtp);
router.post("/register", authLimiter, register);

router.post("/login", authLimiter, login);
router.post("/admin/login", authLimiter, adminLogin);
router.post("/refresh", refresh);
router.post("/logout", logout);

router.post("/password-reset/request-otp", authLimiter, requestPasswordResetOtp);
router.post("/password-reset/verify-otp", authLimiter, verifyPasswordResetOtp);
router.post("/password-reset/confirm", authLimiter, resetPasswordWithOtp);

router.get("/me", authenticate, getMe);
router.get("/sessions", authenticate, getActiveSessions);
router.delete("/sessions/:sessionId", authenticate, revokeSession);

export default router;
