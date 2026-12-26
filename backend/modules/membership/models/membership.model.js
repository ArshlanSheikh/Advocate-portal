import mongoose from "mongoose";
import { USER_PORTAL_ROLES } from "../../users/user.model.js";

export const PLAN_STATUSES = ["UPCOMING", "ACTIVE", "INACTIVE", "EXPIRED"];

const membershipSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 140,
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 1000,
    },
    applicableRoles: {
      type: [String],
      enum: USER_PORTAL_ROLES,
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: "At least one applicable role is required",
      },
      index: true,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    // Integer in smallest currency unit (paise for INR)
    monthlyFee: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "monthlyFee must be a positive integer in paise",
      },
    },
    // Backend-calculated inclusive calendar month count
    totalMonths: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "totalMonths must be a positive integer",
      },
    },
    // Backend-calculated total payable amount in paise (monthlyFee * totalMonths)
    totalAmount: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "totalAmount must be a positive integer in paise",
      },
    },
    paymentDeadline: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: PLAN_STATUSES,
      default: "ACTIVE",
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

membershipSchema.index({ status: 1, startDate: -1 });
membershipSchema.index({ applicableRoles: 1, status: 1 });

const Membership = mongoose.model("Membership", membershipSchema);

export default Membership;
