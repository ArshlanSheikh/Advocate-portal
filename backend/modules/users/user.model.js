import mongoose from "mongoose";

export const USER_ROLES = [
  "SUPER_ADMIN",
  "ADMIN",
  "ADVOCATE",
  "CLERK",
  "TYPIST",
  "STAMP_VENDOR",
];

export const ADMIN_PORTAL_ROLES = ["SUPER_ADMIN", "ADMIN"];
export const USER_PORTAL_ROLES = ["ADVOCATE", "CLERK", "TYPIST", "STAMP_VENDOR"];

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    mobile: {
      type: String,
      required: true,
      trim: true,
    },
    mobileNormalized: {
      type: String,
      default: "",
      trim: true,
      index: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    requestedRole: {
      type: String,
      enum: [...USER_PORTAL_ROLES, null],
      default: null,
    },
    role: {
      type: String,
      enum: USER_ROLES,
      default: "ADVOCATE",
      index: true,
    },
    customPermissions: {
      type: [String],
      default: [],
    },
    accountStatus: {
      type: String,
      enum: ["pending_verification", "active", "rejected", "suspended", "deactivated"],
      default: "active",
      index: true,
    },
    applicationStatus: {
      type: String,
      enum: ["NONE", "PENDING", "APPROVED", "REJECTED"],
      default: "NONE",
      index: true,
    },
    approvalMetadata: {
      reviewedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
      },
      reviewedAt: {
        type: Date,
        default: null,
      },
      rejectionReason: {
        type: String,
        default: "",
        trim: true,
      },
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    isMobileVerified: {
      type: Boolean,
      default: false,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

// Enforces unique mobile numbers for verified registrations while preserving legacy seeded rows
userSchema.index(
  { mobileNormalized: 1 },
  {
    unique: true,
    partialFilterExpression: {
      isMobileVerified: true,
      mobileNormalized: { $type: "string", $gt: "" },
    },
  }
);

const User = mongoose.model("User", userSchema);

export default User;
