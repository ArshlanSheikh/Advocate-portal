import mongoose from "mongoose";
import { USER_PORTAL_ROLES } from "../../users/user.model.js";

export const USER_MEMBERSHIP_STATUSES = [
  "ACTIVE",
  "OVERDUE",
  "COMPLETED",
  "EXPIRED",
  "BLOCKED",
];

export const INSTALLMENT_STATUSES = ["UNPAID", "PAID", "OVERDUE"];

const membershipSnapshotSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    applicableRole: { type: String, enum: USER_PORTAL_ROLES, required: true },
    monthlyFee: { type: Number, required: true, min: 1 },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    paymentDeadline: { type: Date, required: true },
    totalMonths: { type: Number, required: true, min: 1 },
    totalAmount: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const installmentItemSchema = new mongoose.Schema({
  month: {
    type: Number,
    required: true,
    min: 1,
    max: 12,
    validate: {
      validator: Number.isInteger,
      message: "month must be an integer 1..12",
    },
  },
  year: {
    type: Number,
    required: true,
    min: 2000,
    max: 2100,
    validate: {
      validator: Number.isInteger,
      message: "year must be a 4-digit integer",
    },
  },
  // Monthly fee snapshot in paise
  amount: {
    type: Number,
    required: true,
    min: 1,
    validate: {
      validator: Number.isInteger,
      message: "Installment amount must be a positive integer in paise",
    },
  },
  status: {
    type: String,
    enum: INSTALLMENT_STATUSES,
    default: "UNPAID",
  },
  // References central Payment._id (ObjectId) when PAID
  paymentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Payment",
    default: null,
  },
  paidAt: {
    type: Date,
    default: null,
  },
});

const userMembershipSchema = new mongoose.Schema(
  {
    membershipId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Membership",
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    membershipSnapshot: {
      type: membershipSnapshotSchema,
      required: true,
    },
    // Pre-populated calendar-month installments embedded inside UserMembership
    installments: {
      type: [installmentItemSchema],
      default: [],
    },
    // Amounts strictly in paise
    totalPaid: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "totalPaid must be a non-negative integer in paise",
      },
    },
    remainingAmount: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "remainingAmount must be a non-negative integer in paise",
      },
    },
    paidMonths: {
      type: Number,
      default: 0,
      min: 0,
    },
    unpaidMonths: {
      type: Number,
      required: true,
      min: 0,
    },
    totalMonths: {
      type: Number,
      required: true,
      min: 1,
    },
    status: {
      type: String,
      enum: USER_MEMBERSHIP_STATUSES,
      default: "ACTIVE",
      index: true,
    },
    isBlocked: {
      type: Boolean,
      default: false,
      index: true,
    },
    blockedAt: {
      type: Date,
      default: null,
    },
    blockedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    blockReason: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500,
    },
    enrolledAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { timestamps: true }
);

// Prevent duplicate enrollment for the same user and membership plan
userMembershipSchema.index({ membershipId: 1, userId: 1 }, { unique: true });
userMembershipSchema.index({ userId: 1, status: 1 });
userMembershipSchema.index({ status: 1, isBlocked: 1 });
userMembershipSchema.index({ "installments.paymentId": 1 });

const UserMembership = mongoose.model("UserMembership", userMembershipSchema);

export default UserMembership;
