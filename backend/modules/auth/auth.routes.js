import express from "express";
import {
  register,
  login,
  adminLogin,
  refresh,
  logout,
  forgotPassword,
  resetPassword,
  getMe,
} from "./auth.controller.js";
import { authenticate } from "./auth.middleware.js";
import { rateLimitPolicy } from "../../middleware/rateLimit.middleware.js";

const router = express.Router();
const authLimiter = rateLimitPolicy("auth");

router.post("/register", authLimiter, register);
router.post("/login", authLimiter, login);
router.post("/admin/login", authLimiter, adminLogin);
router.post("/refresh", refresh);
router.post("/logout", logout);
router.post("/forgot-password", authLimiter, forgotPassword);
router.post("/reset-password", authLimiter, resetPassword);
router.get("/me", authenticate, getMe);

export default router;
