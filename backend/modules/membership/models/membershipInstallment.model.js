import mongoose from "mongoose";

export const INSTALLMENT_STATUSES = ["UNPAID", "PAID", "OVERDUE"];

const membershipInstallmentSchema = new mongoose.Schema(
  {
    userMembershipId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserMembership",
      required: true,
      index: true,
    },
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
      index: true,
    },
    // References central Payment._id (ObjectId)
    paymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payment",
      default: null,
      index: true,
    },
    paidAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

// Prevent duplicate monthly slots for the same enrollment
membershipInstallmentSchema.index(
  { userMembershipId: 1, year: 1, month: 1 },
  { unique: true }
);
membershipInstallmentSchema.index({ userMembershipId: 1, status: 1, year: 1, month: 1 });
membershipInstallmentSchema.index({ userId: 1, year: 1, month: 1 });

const MembershipInstallment = mongoose.model(
  "MembershipInstallment",
  membershipInstallmentSchema
);

export default MembershipInstallment;
