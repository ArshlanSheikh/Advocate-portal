import mongoose from "mongoose";
import { SERVICE_TYPES } from "./payment.model.js";

export const REFUND_STATUSES = ["PENDING", "PROCESSED", "FAILED"];
export const REFUND_METHODS = ["RAZORPAY", "CASH", "BANK_TRANSFER", "OTHER"];

const refundSchema = new mongoose.Schema(
  {
    refundReference: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    paymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payment",
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    serviceType: {
      type: String,
      enum: SERVICE_TYPES,
      required: true,
      index: true,
    },
    serviceReferenceId: {
      type: String,
      default: null,
      trim: true,
      index: true,
    },
    // Stored strictly in smallest currency unit (paise for INR)
    refundAmount: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "Refund amount must be an integer in the smallest currency unit (e.g., paise)",
      },
    },
    currency: {
      type: String,
      default: "INR",
      uppercase: true,
      trim: true,
    },
    refundMethod: {
      type: String,
      enum: REFUND_METHODS,
      required: true,
    },
    refundStatus: {
      type: String,
      enum: REFUND_STATUSES,
      default: "PENDING",
      index: true,
    },
    providerRefundId: {
      type: String,
      default: null,
      trim: true,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    referenceDetails: {
      type: String,
      default: "",
      trim: true,
      maxlength: 300,
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    processedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    processedAt: {
      type: Date,
      default: null,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
);

refundSchema.index(
  { providerRefundId: 1 },
  { unique: true, partialFilterExpression: { providerRefundId: { $type: "string" } } }
);
refundSchema.index({ paymentId: 1, createdAt: -1 });

const Refund = mongoose.model("Refund", refundSchema);

export default Refund;
