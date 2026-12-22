import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User, { ADMIN_PORTAL_ROLES, USER_PORTAL_ROLES } from "../users/user.model.js";
import UserProfile from "../users/userProfile.model.js";
import { RefreshToken } from "./auth.model.js";
import { resolvePermissions } from "./auth.middleware.js";
import {
  normalizeEmail,
  normalizeMobile,
  isValidEmail,
  isValidMobile,
  requestOtp,
  verifyOtp,
  consumeAuthToken,
} from "../otp/otp.service.js";

const REFRESH_COOKIE_NAME = "bar_refresh_token";

const DEFAULT_DESIGNATION = {
  ADVOCATE: "Advocate",
  CLERK: "Clerk",
  TYPIST: "Typist",
  STAMP_VENDOR: "Stamp Vendor",
};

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

const buildUserPayload = (user) => ({
  id: user._id.toString(),
  fullName: user.fullName,
  email: user.email,
  mobile: user.mobile,
  requestedRole: user.requestedRole || null,
  role: user.role,
  accountStatus: user.accountStatus,
  applicationStatus: user.applicationStatus || "NONE",
  isEmailVerified: Boolean(user.isEmailVerified),
  isMobileVerified: Boolean(user.isMobileVerified),
  permissions: resolvePermissions(user.role, user.customPermissions),
});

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
    user: buildUserPayload(user),
  };
};

const findExistingByMobile = async (rawMobile, normalizedMobile) => {
  const cleanRaw = String(rawMobile || "").trim();
  const candidates = await User.find({
    $or: [
      { mobileNormalized: normalizedMobile },
      { mobile: normalizedMobile },
      ...(cleanRaw ? [{ mobile: cleanRaw }] : []),
    ],
  }).select("_id email mobile mobileNormalized accountStatus");

  if (candidates.length > 0) return candidates[0];

  // Fallback check against legacy rows created without mobileNormalized backfill
  const legacyRows = await User.find({
    $or: [{ mobileNormalized: "" }, { mobileNormalized: null }, { mobileNormalized: { $exists: false } }],
  }).select("_id email mobile");

  return legacyRows.find((u) => normalizeMobile(u.mobile) === normalizedMobile) || null;
};

const validateRegistrationFields = (incoming) => {
  const requiredFields = ["fullName", "email", "mobile", "password"];
  const missingFields = requiredFields.filter(
    (f) => incoming[f] === null || incoming[f] === undefined || String(incoming[f]).trim() === ""
  );

  if (missingFields.length > 0) {
    return {
      status: 400,
      message: "Required fields are missing",
      error: missingFields,
    };
  }

  const email = normalizeEmail(incoming.email);
  if (!isValidEmail(email)) {
    return {
      status: 400,
      message: "Please provide a valid email address",
      error: ["email"],
    };
  }

  const mobileNormalized = normalizeMobile(incoming.mobile);
  if (!isValidMobile(mobileNormalized)) {
    return {
      status: 400,
      message: "Please provide a valid mobile number (10 to 15 digits)",
      error: ["mobile"],
    };
  }

  if (String(incoming.password).length < 8) {
    return {
      status: 400,
      message: "Password must be at least 8 characters long",
      error: ["password"],
    };
  }

  const rawRequestedRole = String(incoming.requestedRole || incoming.role || "").trim().toUpperCase();
  if (!USER_PORTAL_ROLES.includes(rawRequestedRole)) {
    return {
      status: 400,
      message: "Please select a valid designation (Advocate, Clerk, Typist, or Stamp Vendor)",
      error: ["requestedRole"],
    };
  }

  return {
    fullName: String(incoming.fullName).trim(),
    email,
    mobile: mobileNormalized,
    rawMobile: String(incoming.mobile).trim(),
    password: String(incoming.password),
    requestedRole: rawRequestedRole,
  };
};

const ensureEmailAndMobileUnique = async ({ email, rawMobile, normalizedMobile }) => {
  const existingEmail = await User.findOne({ email }).select("_id");
  if (existingEmail) {
    return {
      status: 409,
      message: "An account with this email address already exists",
      error: ["email"],
    };
  }

  const existingMobile = await findExistingByMobile(rawMobile, normalizedMobile);
  if (existingMobile) {
    return {
      status: 409,
      message: "An account with this mobile number already exists",
      error: ["mobile"],
    };
  }

  return null;
};

const requestRegistrationOtp = async (req, res, next) => {
  try {
    const incoming = req.body || {};
    const mobileNormalized = normalizeMobile(incoming.mobile);
    if (!isValidMobile(mobileNormalized)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid mobile number (10 to 15 digits)",
        data: null,
        error: ["mobile"],
      });
    }

    const rawEmail = String(incoming.email || "").trim();
    let email = "";
    if (rawEmail) {
      email = normalizeEmail(rawEmail);
      if (!isValidEmail(email)) {
        return res.status(400).json({
          success: false,
          message: "Please provide a valid email address",
          data: null,
          error: ["email"],
        });
      }
      const existingEmail = await User.findOne({ email }).select("_id");
      if (existingEmail) {
        return res.status(409).json({
          success: false,
          message: "An account with this email address already exists",
          data: null,
          error: ["email"],
        });
      }
    }

    const existingMobile = await findExistingByMobile(incoming.mobile, mobileNormalized);
    if (existingMobile) {
      return res.status(409).json({
        success: false,
        message: "An account with this mobile number already exists",
        data: null,
        error: ["mobile"],
      });
    }

    const otpResult = await requestOtp({
      purpose: "REGISTRATION",
      mobile: mobileNormalized,
      email,
    });

    return res.status(200).json({
      success: true,
      message: "Verification OTP sent to your mobile number",
      data: otpResult,
      error: null,
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({
        success: false,
        message: err.message,
        data: null,
        error: err.errorCode || "OTP_ERROR",
      });
    }
    next(err);
  }
};

const verifyRegistrationOtp = async (req, res, next) => {
  try {
    const { mobile, otp } = req.body || {};
    const result = await verifyOtp({
      purpose: "REGISTRATION",
      mobile,
      otp,
    });

    return res.status(200).json({
      success: true,
      message: "Mobile number verified successfully",
      data: {
        verified: true,
        verificationToken: result.authToken,
        mobile: result.mobile,
      },
      error: null,
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({
        success: false,
        message: err.message,
        data: null,
        error: err.errorCode || "OTP_VERIFICATION_FAILED",
      });
    }
    next(err);
  }
};

const register = async (req, res, next) => {
  try {
    const incoming = req.body || {};
    const parsed = validateRegistrationFields(incoming);
    if (parsed.error) {
      return res.status(parsed.status).json({
        success: false,
        message: parsed.message,
        data: null,
        error: parsed.error,
      });
    }

    const verificationToken = String(incoming.verificationToken || "").trim();
    if (!verificationToken) {
      return res.status(400).json({
        success: false,
        message: "Mobile OTP verification is required before completing registration",
        data: null,
        error: ["verificationToken"],
      });
    }

    const duplicate = await ensureEmailAndMobileUnique({
      email: parsed.email,
      rawMobile: parsed.rawMobile,
      normalizedMobile: parsed.mobile,
    });
    if (duplicate) {
      return res.status(duplicate.status).json({
        success: false,
        message: duplicate.message,
        data: null,
        error: duplicate.error,
      });
    }

    await consumeAuthToken({
      purpose: "REGISTRATION",
      mobile: parsed.mobile,
      token: verificationToken,
    });

    const passwordHash = await bcrypt.hash(parsed.password, 12);

    const user = await User.create({
      fullName: parsed.fullName,
      email: parsed.email,
      mobile: parsed.mobile,
      mobileNormalized: parsed.mobile,
      passwordHash,
      requestedRole: parsed.requestedRole,
      role: parsed.requestedRole,
      accountStatus: "pending_verification",
      applicationStatus: "PENDING",
      isMobileVerified: true,
    });

    await UserProfile.create({
      userId: user._id,
      fullName: user.fullName,
      professionalDesignation: DEFAULT_DESIGNATION[parsed.requestedRole] || "Other",
      verificationStatus: "incomplete",
    });

    return res.status(201).json({
      success: true,
      message: "Registration application submitted. It is now awaiting Bar Association administration approval.",
      data: {
        pendingApproval: true,
        user: {
          id: user._id.toString(),
          fullName: user.fullName,
          email: user.email,
          mobile: user.mobile,
          requestedRole: user.requestedRole,
          role: user.role,
          accountStatus: user.accountStatus,
          applicationStatus: user.applicationStatus,
          isMobileVerified: user.isMobileVerified,
        },
      },
      error: null,
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({
        success: false,
        message: err.message,
        data: null,
        error: err.errorCode || "REGISTRATION_ERROR",
      });
    }
    if (err.code === 11000) {
      const duplicateField = err.keyPattern?.email
        ? "email"
        : err.keyPattern?.mobileNormalized
          ? "mobile"
          : "account";
      return res.status(409).json({
        success: false,
        message:
          duplicateField === "mobile"
            ? "An account with this mobile number already exists"
            : duplicateField === "email"
              ? "An account with this email address already exists"
              : "Email or mobile number is already registered",
        data: null,
        error: [duplicateField],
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

    const email = normalizeEmail(incoming.email);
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

    if (user.accountStatus === "pending_verification") {
      return res.status(403).json({
        success: false,
        message: "Your account is pending administrative approval. You will be able to sign in once approved.",
        data: { accountStatus: user.accountStatus, requestedRole: user.requestedRole },
        error: "ACCOUNT_PENDING_APPROVAL",
      });
    }

    if (user.accountStatus === "rejected") {
      const reason = user.approvalMetadata?.rejectionReason || "";
      return res.status(403).json({
        success: false,
        message: reason
          ? `Your registration was rejected: ${reason}`
          : "Your registration was rejected by the administration.",
        data: { accountStatus: user.accountStatus, rejectionReason: reason },
        error: "ACCOUNT_REJECTED",
      });
    }

    if (user.accountStatus !== "active") {
      return res.status(403).json({
        success: false,
        message: "Your account is suspended or deactivated",
        data: { accountStatus: user.accountStatus },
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
        user: buildUserPayload(user),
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

const requestPasswordResetOtp = async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const mobileNormalized = normalizeMobile(req.body?.mobile);

    if (!isValidEmail(email) || !isValidMobile(mobileNormalized)) {
      return res.status(400).json({
        success: false,
        message: "Valid email address and mobile number are required",
        data: null,
        error: ["email", "mobile"],
      });
    }

    // Never expose whether an email/mobile combination exists or its status
    let otpResult = {
      otpSent: true,
      expiresInSeconds: 600,
      cooldownSeconds: Number(process.env.OTP_RESEND_COOLDOWN_MS) >= 0
        ? Math.round(Number(process.env.OTP_RESEND_COOLDOWN_MS) / 1000)
        : 30,
    };

    const user = await User.findOne({ email });
    const mobileMatches = Boolean(
      user && normalizeMobile(user.mobileNormalized || user.mobile) === mobileNormalized
    );
    const eligibleForReset = Boolean(
      mobileMatches && !["suspended", "deactivated", "rejected"].includes(user.accountStatus)
    );

    if (eligibleForReset) {
      otpResult = await requestOtp({
        purpose: "PASSWORD_RESET",
        mobile: mobileNormalized,
        email: user.email,
        userId: user._id,
      });
    }

    return res.status(200).json({
      success: true,
      message:
        "If an eligible account matching those details exists, a password reset OTP has been sent to the registered mobile number.",
      data: otpResult,
      error: null,
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({
        success: false,
        message: err.message,
        data: null,
        error: err.errorCode || "OTP_ERROR",
      });
    }
    next(err);
  }
};

const verifyPasswordResetOtp = async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const mobileNormalized = normalizeMobile(req.body?.mobile);
    const otp = String(req.body?.otp || "").trim();

    if (!isValidEmail(email) || !isValidMobile(mobileNormalized) || !otp) {
      return res.status(400).json({
        success: false,
        message: "Email, mobile number, and OTP are required",
        data: null,
        error: ["email", "mobile", "otp"],
      });
    }

    const result = await verifyOtp({
      purpose: "PASSWORD_RESET",
      mobile: mobileNormalized,
      email,
      otp,
    });

    return res.status(200).json({
      success: true,
      message: "OTP verified successfully",
      data: {
        verified: true,
        resetAuthorizationToken: result.authToken,
        email: result.email,
        mobile: result.mobile,
      },
      error: null,
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({
        success: false,
        message: err.message,
        data: null,
        error: err.errorCode || "OTP_VERIFICATION_FAILED",
      });
    }
    next(err);
  }
};

const resetPasswordWithOtp = async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const mobileNormalized = normalizeMobile(req.body?.mobile);
    const resetAuthorizationToken = String(req.body?.resetAuthorizationToken || "").trim();
    const newPassword = String(req.body?.newPassword || "");

    if (!isValidEmail(email) || !isValidMobile(mobileNormalized) || !resetAuthorizationToken || newPassword.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Valid verification token, email, mobile number, and new password (min 8 characters) are required",
        data: null,
        error: ["resetAuthorizationToken", "newPassword"],
      });
    }

    const consumed = await consumeAuthToken({
      purpose: "PASSWORD_RESET",
      mobile: mobileNormalized,
      email,
      token: resetAuthorizationToken,
    });

    const user = await User.findById(consumed.userId || null) || await User.findOne({ email });
    if (!user || user.email !== email || normalizeMobile(user.mobileNormalized || user.mobile) !== mobileNormalized) {
      return res.status(400).json({
        success: false,
        message: "Account verification mismatch",
        data: null,
        error: "ACCOUNT_MATCH_FAILED",
      });
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    user.passwordHash = passwordHash;
    if (!user.mobileNormalized) {
      user.mobileNormalized = mobileNormalized;
    }
    user.isMobileVerified = true;
    await user.save();

    await RefreshToken.updateMany(
      { userId: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    return res.status(200).json({
      success: true,
      message: "Password reset successfully. Please sign in with your new password.",
      data: null,
      error: null,
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({
        success: false,
        message: err.message,
        data: null,
        error: err.errorCode || "PASSWORD_RESET_ERROR",
      });
    }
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
};
