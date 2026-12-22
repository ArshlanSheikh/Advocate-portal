import mongoose from "mongoose";

export const OTP_PURPOSES = ["REGISTRATION", "PASSWORD_RESET"];

const otpTokenSchema = new mongoose.Schema(
  {
    purpose: {
      type: String,
      enum: OTP_PURPOSES,
      required: true,
      index: true,
    },
    mobile: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    email: {
      type: String,
      default: "",
      lowercase: true,
      trim: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    otpHash: {
      type: String,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 },
    },
    resendAfter: {
      type: Date,
      required: true,
    },
    attempts: {
      type: Number,
      default: 0,
    },
    maxAttempts: {
      type: Number,
      default: 5,
    },
    usedAt: {
      type: Date,
      default: null,
    },
    authTokenHash: {
      type: String,
      default: null,
      index: true,
    },
    authTokenExpiresAt: {
      type: Date,
      default: null,
    },
    authTokenUsedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

otpTokenSchema.index({ purpose: 1, mobile: 1, createdAt: -1 });

const OtpToken = mongoose.model("OtpToken", otpTokenSchema);

export default OtpToken;
