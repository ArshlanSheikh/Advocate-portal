import crypto from "crypto";
import OtpToken, { OTP_PURPOSES } from "./otp.model.js";

const DEFAULT_OTP_EXPIRY_MS = 10 * 60 * 1000;
const DEFAULT_AUTH_TOKEN_EXPIRY_MS = 10 * 60 * 1000;

export const normalizeEmail = (email) => String(email || "").trim().toLowerCase();

/**
 * Normalizes phone inputs cleanly (strips separators, normalizes +91/0 prefixes on 10-digit Indian numbers)
 * so duplicate checks and OTP bindings cannot be bypassed via formatting differences.
 */
export const normalizeMobile = (mobile) => {
  const digits = String(mobile || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
};

export const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(email));

export const isValidMobile = (mobile) => {
  const normalized = normalizeMobile(mobile);
  return normalized.length >= 10 && normalized.length <= 15;
};

const hashValue = (value) =>
  crypto.createHash("sha256").update(String(value)).digest("hex");

const createOtpError = (status, message, errorCode) => {
  const err = new Error(message);
  err.status = status;
  err.errorCode = errorCode;
  return err;
};

const getCooldownMs = () => {
  const envVal = Number(process.env.OTP_RESEND_COOLDOWN_MS);
  if (!Number.isNaN(envVal) && envVal >= 0) return envVal;
  return 30 * 1000;
};

/**
 * Pluggable OTP delivery adapter.
 * Never returns or logs OTP in production; future SMS providers plug in here cleanly.
 */
const deliverOtp = async ({ otp, purpose }) => {
  if (process.env.NODE_ENV === "production") {
    return { delivered: true };
  }
  return {
    delivered: true,
    devOtp: otp,
    purpose,
  };
};

export const requestOtp = async ({
  purpose,
  mobile,
  email = "",
  userId = null,
  expiryMs = DEFAULT_OTP_EXPIRY_MS,
  cooldownMs = getCooldownMs(),
}) => {
  if (!OTP_PURPOSES.includes(purpose)) {
    throw createOtpError(400, "Unsupported OTP purpose", "INVALID_OTP_PURPOSE");
  }

  const normalizedMobile = normalizeMobile(mobile);
  const normalizedEmail = normalizeEmail(email);
  if (!isValidMobile(normalizedMobile)) {
    throw createOtpError(400, "Please provide a valid mobile number", ["mobile"]);
  }

  const now = new Date();
  if (cooldownMs > 0) {
    const recent = await OtpToken.findOne({
      purpose,
      mobile: normalizedMobile,
      usedAt: null,
      expiresAt: { $gt: now },
      resendAfter: { $gt: now },
    }).sort({ createdAt: -1 });

    if (recent) {
      const waitSec = Math.max(1, Math.ceil((recent.resendAfter.getTime() - now.getTime()) / 1000));
      throw createOtpError(429, `Please wait ${waitSec} seconds before requesting another OTP`, "OTP_COOLDOWN");
    }
  }

  // Invalidate prior unconsumed OTPs for the same purpose + mobile
  await OtpToken.updateMany(
    { purpose, mobile: normalizedMobile, usedAt: null },
    { $set: { usedAt: now } }
  );

  const rawOtp = String(crypto.randomInt(100000, 999999));
  const otpHash = hashValue(`${purpose}:${normalizedMobile}:${rawOtp}`);

  await OtpToken.create({
    purpose,
    mobile: normalizedMobile,
    email: normalizedEmail,
    userId,
    otpHash,
    expiresAt: new Date(now.getTime() + expiryMs),
    resendAfter: new Date(now.getTime() + cooldownMs),
  });

  const delivery = await deliverOtp({ mobile: normalizedMobile, otp: rawOtp, purpose });

  return {
    otpSent: true,
    expiresInSeconds: Math.round(expiryMs / 1000),
    cooldownSeconds: Math.round(cooldownMs / 1000),
    ...(delivery.devOtp ? { devOtp: delivery.devOtp } : {}),
  };
};

export const verifyOtp = async ({
  purpose,
  mobile,
  email = "",
  otp,
  authTokenExpiryMs = DEFAULT_AUTH_TOKEN_EXPIRY_MS,
}) => {
  if (!OTP_PURPOSES.includes(purpose)) {
    throw createOtpError(400, "Unsupported OTP purpose", "INVALID_OTP_PURPOSE");
  }

  const normalizedMobile = normalizeMobile(mobile);
  const normalizedEmail = normalizeEmail(email);
  const cleanOtp = String(otp || "").trim();

  if (!isValidMobile(normalizedMobile) || !cleanOtp) {
    throw createOtpError(400, "Valid mobile number and OTP are required", ["mobile", "otp"]);
  }

  const now = new Date();
  const filter = {
    purpose,
    mobile: normalizedMobile,
    usedAt: null,
    expiresAt: { $gt: now },
  };
  if (normalizedEmail) {
    filter.email = normalizedEmail;
  }

  const otpDoc = await OtpToken.findOne(filter).sort({ createdAt: -1 });
  if (!otpDoc) {
    throw createOtpError(400, "Invalid or expired OTP", "INVALID_OTP");
  }

  if (otpDoc.attempts >= otpDoc.maxAttempts) {
    otpDoc.usedAt = now;
    await otpDoc.save();
    throw createOtpError(429, "Maximum OTP verification attempts exceeded. Please request a new OTP.", "OTP_MAX_ATTEMPTS");
  }

  const expectedHash = hashValue(`${purpose}:${normalizedMobile}:${cleanOtp}`);
  if (otpDoc.otpHash !== expectedHash) {
    otpDoc.attempts += 1;
    if (otpDoc.attempts >= otpDoc.maxAttempts) {
      otpDoc.usedAt = now;
    }
    await otpDoc.save();
    throw createOtpError(400, "Invalid or expired OTP", "INVALID_OTP");
  }

  const rawAuthToken = crypto.randomBytes(32).toString("hex");
  const updated = await OtpToken.findOneAndUpdate(
    { _id: otpDoc._id, usedAt: null },
    {
      $set: {
        usedAt: now,
        authTokenHash: hashValue(rawAuthToken),
        authTokenExpiresAt: new Date(now.getTime() + authTokenExpiryMs),
        authTokenUsedAt: null,
      },
    },
    { new: true }
  );

  if (!updated) {
    throw createOtpError(400, "OTP has already been used", "INVALID_OTP");
  }

  return {
    verified: true,
    authToken: rawAuthToken,
    userId: updated.userId,
    mobile: updated.mobile,
    email: updated.email,
  };
};

export const consumeAuthToken = async ({ purpose, mobile, email = "", token }) => {
  if (!OTP_PURPOSES.includes(purpose)) {
    throw createOtpError(400, "Unsupported authorization purpose", "INVALID_OTP_PURPOSE");
  }

  const normalizedMobile = normalizeMobile(mobile);
  const normalizedEmail = normalizeEmail(email);
  const cleanToken = String(token || "").trim();

  if (!cleanToken || !isValidMobile(normalizedMobile)) {
    throw createOtpError(400, "Mobile verification is required before completing this action", "VERIFICATION_REQUIRED");
  }

  const now = new Date();
  const query = {
    purpose,
    mobile: normalizedMobile,
    usedAt: { $ne: null },
    authTokenHash: hashValue(cleanToken),
    authTokenUsedAt: null,
    authTokenExpiresAt: { $gt: now },
  };
  if (normalizedEmail) {
    query.email = normalizedEmail;
  }

  const consumed = await OtpToken.findOneAndUpdate(
    query,
    { $set: { authTokenUsedAt: now } },
    { new: true }
  );

  if (!consumed) {
    throw createOtpError(400, "Verification token is invalid, expired, or already used", "INVALID_AUTH_TOKEN");
  }

  return consumed;
};

export const cleanupExpiredOtps = async (now = new Date()) => {
  const result = await OtpToken.deleteMany({
    expiresAt: { $lte: now },
    $or: [{ authTokenExpiresAt: null }, { authTokenExpiresAt: { $lte: now } }],
  });
  return result.deletedCount || 0;
};
