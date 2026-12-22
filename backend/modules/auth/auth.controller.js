import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User, { ADMIN_PORTAL_ROLES, USER_PORTAL_ROLES } from "../users/user.model.js";
import UserProfile from "../users/userProfile.model.js";
import { RefreshToken, PasswordResetToken, OtpToken } from "./auth.model.js";
import { resolvePermissions } from "./auth.middleware.js";

const REFRESH_COOKIE_NAME = "bar_refresh_token";

const hashToken = (rawToken) =>
  crypto.createHash("sha256").update(rawToken).digest("hex");

const signAccessToken = (user) =>
  jwt.sign(
    { sub: user._id.toString(), role: user.role },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: process.env.JWT_ACCESS_EXPIRES || "15m" }
  );

const getRefreshExpiryDate = () => {
  const days = Number(process.env.JWT_REFRESH_EXPIRES_DAYS || 7);
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
};

const setRefreshCookie = (res, rawToken) => {
  res.cookie(REFRESH_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    expires: getRefreshExpiryDate(),
    path: "/api/v1/auth",
  });
};

const issueSession = async (user, req, res) => {
  const accessToken = signAccessToken(user);
  const rawRefresh = crypto.randomBytes(40).toString("hex");
  const tokenHash = hashToken(rawRefresh);

  await RefreshToken.create({
    userId: user._id,
    tokenHash,
    expiresAt: getRefreshExpiryDate(),
    userAgent: req.headers["user-agent"] || "",
    ipAddress: req.ip || "",
  });

  setRefreshCookie(res, rawRefresh);

  return {
    accessToken,
    user: {
      id: user._id.toString(),
      fullName: user.fullName,
      email: user.email,
      mobile: user.mobile,
      role: user.role,
      accountStatus: user.accountStatus,
      isEmailVerified: user.isEmailVerified,
      permissions: resolvePermissions(user.role, user.customPermissions),
    },
  };
};

const register = async (req, res, next) => {
  try {
    const incoming = req.body || {};
    const requiredFields = ["fullName", "email", "mobile", "password"];
    const missingFields = requiredFields.filter(
      (f) => incoming[f] === null || incoming[f] === undefined || String(incoming[f]).trim() === ""
    );

    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Required fields are missing",
        data: null,
        error: missingFields,
      });
    }

    const email = String(incoming.email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address",
        data: null,
        error: ["email"],
      });
    }

    if (String(incoming.password).length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters long",
        data: null,
        error: ["password"],
      });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
        data: null,
        error: ["email"],
      });
    }

    const passwordHash = await bcrypt.hash(String(incoming.password), 12);

    // Allow only non-privileged user portal roles on public registration — never ADMIN/SUPER_ADMIN
    const requestedRole = String(incoming.role || "").trim().toUpperCase();
    const assignedRole = USER_PORTAL_ROLES.includes(requestedRole)
      ? requestedRole
      : "ADVOCATE";

    const DEFAULT_DESIGNATION = {
      ADVOCATE: "Advocate",
      CLERK: "Clerk",
      TYPIST: "Typist",
      STAMP_VENDOR: "Stamp Vendor",
    };

    const user = await User.create({
      fullName: String(incoming.fullName).trim(),
      email,
      mobile: String(incoming.mobile).trim(),
      passwordHash,
      role: assignedRole,
      accountStatus: "active",
    });

    await UserProfile.create({
      userId: user._id,
      fullName: user.fullName,
      professionalDesignation: DEFAULT_DESIGNATION[assignedRole] || "Other",
      enrollmentNumber: incoming.enrollmentNumber
        ? String(incoming.enrollmentNumber).trim().toUpperCase()
        : undefined,
      stateBarCouncil: incoming.stateBarCouncil
        ? String(incoming.stateBarCouncil).trim()
        : assignedRole === "ADVOCATE"
          ? "State Bar Council"
          : "",
      verificationStatus: "incomplete",
    });

    const session = await issueSession(user, req, res);

    return res.status(201).json({
      success: true,
      message: "Registration successful",
      data: session,
      error: null,
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Email or enrollment number already registered",
        data: null,
        error: err.keyValue,
      });
    }
    next(err);
  }
};

const loginWithRoles = async (req, res, next, allowedRoles = null) => {
  try {
    const incoming = req.body || {};
    const requiredFields = ["email", "password"];
    const missingFields = requiredFields.filter(
      (f) => incoming[f] === null || incoming[f] === undefined || String(incoming[f]).trim() === ""
    );

    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
        data: null,
        error: missingFields,
      });
    }

    const email = String(incoming.email).trim().toLowerCase();
    const user = await User.findOne({ email }).select("+passwordHash");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
        data: null,
        error: "INVALID_CREDENTIALS",
      });
    }

    const passwordMatches = await bcrypt.compare(String(incoming.password), user.passwordHash);
    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
        data: null,
        error: "INVALID_CREDENTIALS",
      });
    }

    if (user.accountStatus !== "active") {
      return res.status(403).json({
        success: false,
        message: "Your account is suspended or deactivated",
        data: null,
        error: "ACCOUNT_INACTIVE",
      });
    }

    if (Array.isArray(allowedRoles) && !allowedRoles.includes(user.role)) {
      return res.status(403).json({
        success: false,
        message: "Administrative authorization required for this portal",
        data: null,
        error: "FORBIDDEN",
      });
    }

    user.lastLoginAt = new Date();
    await user.save();

    const session = await issueSession(user, req, res);

    return res.status(200).json({
      success: true,
      message: "Login successful",
      data: session,
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const login = (req, res, next) => loginWithRoles(req, res, next, null);
const adminLogin = (req, res, next) => loginWithRoles(req, res, next, ADMIN_PORTAL_ROLES);

const refresh = async (req, res, next) => {
  try {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
    if (!rawRefresh) {
      return res.status(401).json({
        success: false,
        message: "Refresh token missing",
        data: null,
        error: "NO_REFRESH_TOKEN",
      });
    }

    const currentHash = hashToken(rawRefresh);
    const tokenDoc = await RefreshToken.findOne({ tokenHash: currentHash });

    if (!tokenDoc) {
      return res.status(401).json({
        success: false,
        message: "Invalid refresh token",
        data: null,
        error: "INVALID_REFRESH_TOKEN",
      });
    }

    // Reuse detection: if a previously rotated/revoked token is replayed, revoke all tokens for this user
    if (tokenDoc.revokedAt) {
      await RefreshToken.updateMany(
        { userId: tokenDoc.userId, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
      res.clearCookie(REFRESH_COOKIE_NAME, { path: "/api/v1/auth" });
      return res.status(401).json({
        success: false,
        message: "Session invalidated for security. Please log in again.",
        data: null,
        error: "TOKEN_REUSE_DETECTED",
      });
    }

    if (tokenDoc.expiresAt < new Date()) {
      return res.status(401).json({
        success: false,
        message: "Session expired. Please log in again.",
        data: null,
        error: "REFRESH_EXPIRED",
      });
    }

    const user = await User.findById(tokenDoc.userId);
    if (!user || user.accountStatus !== "active") {
      return res.status(401).json({
        success: false,
        message: "Account unavailable",
        data: null,
        error: "UNAUTHORIZED",
      });
    }

    const nextRawRefresh = crypto.randomBytes(40).toString("hex");
    const nextHash = hashToken(nextRawRefresh);

    tokenDoc.revokedAt = new Date();
    tokenDoc.replacedByTokenHash = nextHash;
    await tokenDoc.save();

    await RefreshToken.create({
      userId: user._id,
      tokenHash: nextHash,
      expiresAt: getRefreshExpiryDate(),
      userAgent: req.headers["user-agent"] || "",
      ipAddress: req.ip || "",
    });

    setRefreshCookie(res, nextRawRefresh);

    return res.status(200).json({
      success: true,
      message: "Token refreshed",
      data: {
        accessToken: signAccessToken(user),
        user: {
          id: user._id.toString(),
          fullName: user.fullName,
          email: user.email,
          mobile: user.mobile,
          role: user.role,
          permissions: resolvePermissions(user.role, user.customPermissions),
        },
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const logout = async (req, res, next) => {
  try {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
    if (rawRefresh) {
      await RefreshToken.updateOne(
        { tokenHash: hashToken(rawRefresh), revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
    }

    res.clearCookie(REFRESH_COOKIE_NAME, { path: "/api/v1/auth" });

    return res.status(200).json({
      success: true,
      message: "Logged out successfully",
      data: null,
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const forgotPassword = async (req, res, next) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email is required",
        data: null,
        error: ["email"],
      });
    }

    const user = await User.findOne({ email });
    let devResetToken = null;

    if (user) {
      const rawToken = crypto.randomBytes(32).toString("hex");
      await PasswordResetToken.create({
        userId: user._id,
        tokenHash: hashToken(rawToken),
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      });
      if (process.env.NODE_ENV === "development") {
        devResetToken = rawToken;
      }
    }

    return res.status(200).json({
      success: true,
      message: "If an account exists for that email, password reset instructions have been issued.",
      data: devResetToken ? { devResetToken } : null,
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const resetPassword = async (req, res, next) => {
  try {
    const { token, newPassword } = req.body || {};
    if (!token || !newPassword || String(newPassword).length < 8) {
      return res.status(400).json({
        success: false,
        message: "Valid reset token and a new password (min 8 characters) are required",
        data: null,
        error: ["token", "newPassword"],
      });
    }

    const resetDoc = await PasswordResetToken.findOne({
      tokenHash: hashToken(String(token)),
      usedAt: null,
      expiresAt: { $gt: new Date() },
    });

    if (!resetDoc) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired password reset token",
        data: null,
        error: "INVALID_RESET_TOKEN",
      });
    }

    const passwordHash = await bcrypt.hash(String(newPassword), 12);
    await User.updateOne({ _id: resetDoc.userId }, { $set: { passwordHash } });
    resetDoc.usedAt = new Date();
    await resetDoc.save();

    // Revoke all existing sessions on password reset
    await RefreshToken.updateMany(
      { userId: resetDoc.userId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    return res.status(200).json({
      success: true,
      message: "Password reset successfully. Please sign in with your new password.",
      data: null,
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const getMe = async (req, res) => {
  return res.status(200).json({
    success: true,
    message: "Current user retrieved",
    data: {
      user: req.user,
    },
    error: null,
  });
};

const requestOtp = async (req, res, next) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const purpose = ["email_verification", "login_verification", "password_reset"].includes(req.body?.purpose)
      ? req.body.purpose
      : "email_verification";

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email is required",
        data: null,
        error: ["email"],
      });
    }

    const user = await User.findOne({ email });
    let devOtp = null;

    if (user && user.accountStatus === "active") {
      await OtpToken.updateMany(
        { userId: user._id, purpose, usedAt: null },
        { $set: { usedAt: new Date() } }
      );
      const rawOtp = String(crypto.randomInt(100000, 999999));
      await OtpToken.create({
        userId: user._id,
        purpose,
        otpHash: hashToken(`${user._id.toString()}:${purpose}:${rawOtp}`),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      });
      if (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test") {
        devOtp = rawOtp;
      }
    }

    return res.status(200).json({
      success: true,
      message: "If an eligible account exists, a verification OTP has been issued.",
      data: devOtp ? { devOtp, purpose } : null,
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const verifyOtp = async (req, res, next) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const otp = String(req.body?.otp || "").trim();
    const purpose = ["email_verification", "login_verification", "password_reset"].includes(req.body?.purpose)
      ? req.body.purpose
      : "email_verification";

    if (!email || !otp) {
      return res.status(400).json({
        success: false,
        message: "Email and OTP are required",
        data: null,
        error: ["email", "otp"],
      });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired OTP",
        data: null,
        error: "INVALID_OTP",
      });
    }

    const otpDoc = await OtpToken.findOne({
      userId: user._id,
      purpose,
      usedAt: null,
      expiresAt: { $gt: new Date() },
    }).sort({ createdAt: -1 });

    if (!otpDoc || otpDoc.attempts >= 5) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired OTP",
        data: null,
        error: "INVALID_OTP",
      });
    }

    const expectedHash = hashToken(`${user._id.toString()}:${purpose}:${otp}`);
    if (otpDoc.otpHash !== expectedHash) {
      otpDoc.attempts += 1;
      await otpDoc.save();
      return res.status(400).json({
        success: false,
        message: "Invalid or expired OTP",
        data: null,
        error: "INVALID_OTP",
      });
    }

    otpDoc.usedAt = new Date();
    await otpDoc.save();

    if (purpose === "email_verification" && !user.isEmailVerified) {
      user.isEmailVerified = true;
      await user.save();
    }

    return res.status(200).json({
      success: true,
      message: "OTP verified successfully",
      data: {
        verified: true,
        purpose,
        isEmailVerified: user.isEmailVerified,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const getActiveSessions = async (req, res, next) => {
  try {
    const sessions = await RefreshToken.find({
      userId: req.user.id,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    })
      .select("_id userAgent ipAddress createdAt expiresAt")
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      message: "Active sessions retrieved",
      data: { sessions },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const revokeSession = async (req, res, next) => {
  try {
    const session = await RefreshToken.findOneAndUpdate(
      { _id: req.params.sessionId, userId: req.user.id, revokedAt: null },
      { $set: { revokedAt: new Date() } },
      { new: true }
    );

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Active session not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Session revoked successfully",
      data: { sessionId: session._id.toString() },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

export {
  register,
  login,
  adminLogin,
  refresh,
  logout,
  forgotPassword,
  resetPassword,
  getMe,
  requestOtp,
  verifyOtp,
  getActiveSessions,
  revokeSession,
};
