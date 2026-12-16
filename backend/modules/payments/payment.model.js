import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MembershipCategory",
      default: null,
    },
    membershipId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Membership",
      default: null,
    },
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MembershipApplication",
      default: null,
    },
    paymentType: {
      type: String,
      enum: ["admission", "renewal", "welfare_cess", "other"],
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
    },
    currency: {
      type: String,
      default: "INR",
    },
    gateway: {
      type: String,
      enum: ["razorpay", "offline_bank", "sandbox"],
      default: "sandbox",
    },
    gatewayOrderId: {
      type: String,
      required: true,
      index: true,
    },
    gatewayPaymentId: {
      type: String,
      sparse: true,
      unique: true,
    },
    gatewaySignature: {
      type: String,
      select: false,
    },
    receiptNumber: {
      type: String,
      sparse: true,
      unique: true,
    },
    status: {
      type: String,
      enum: ["created", "pending", "verified", "failed", "refunded"],
      default: "created",
      index: true,
    },
    paidAt: {
      type: Date,
      default: null,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    notes: {
      type: String,
      default: "",
    },
    refund: {
      amount: { type: Number, default: 0 },
      reason: { type: String, default: "" },
      referenceId: { type: String, default: "" },
      refundedAt: { type: Date, default: null },
      processedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    },
  },
  { timestamps: true }
);

paymentSchema.index({ userId: 1, createdAt: -1 });
paymentSchema.index({ status: 1, createdAt: -1 });

const Payment = mongoose.model("Payment", paymentSchema);

export default Payment;
