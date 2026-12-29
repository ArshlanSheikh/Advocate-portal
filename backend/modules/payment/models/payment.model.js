import mongoose from "mongoose";

export const SERVICE_TYPES = ["MEMBERSHIP", "DONATION", "VAKALATNAMA", "OTHER"];
export const PAYMENT_METHODS = ["ONLINE", "CASH", "BANK_TRANSFER", "OTHER"];
export const OFFLINE_PAYMENT_METHODS = ["CASH", "BANK_TRANSFER", "OTHER"];
export const PAYMENT_PROVIDERS = ["RAZORPAY", "OFFLINE"];
export const PAYMENT_STATUSES = ["PENDING", "SUCCESS", "FAILED", "CANCELLED", "PARTIALLY_REFUNDED", "REFUNDED",];
export const CALLBACK_STATUSES = ["NOT_APPLICABLE", "PENDING", "DELIVERED", "FAILED"];



const paymentSchema = new mongoose.Schema(
  {
    paymentReference: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    // Stored strictly in smallest currency unit (paise for INR)
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "Amount must be an integer in the smallest currency unit (e.g., paise)",
      },
    },
    refundedAmount: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "Refunded amount must be an integer in the smallest currency unit",
      },
    },
    currency: {
      type: String,
      default: "INR",
      uppercase: true,
      trim: true,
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
    paymentMethod: {
      type: String,
      enum: PAYMENT_METHODS,
      required: true,
      index: true,
    },
    paymentProvider: {
      type: String,
      enum: PAYMENT_PROVIDERS,
      required: true,
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: "PENDING",
      index: true,
    },
    providerOrderId: {
      type: String,
      default: null,
      trim: true,
    },
    providerPaymentId: {
      type: String,
      default: null,
      trim: true,
    },
    providerSignature: {
      type: String,
      default: null,
      select: false,
    },
    transactionReference: {
      type: String,
      default: null,
      trim: true,
      index: true,
    },
    receiptNumber: {
      type: String,
      default: null,
      trim: true,
    },
    receivedAt: {
      type: Date,
      default: null,
      index: true,
    },
    expiresAt: {
      type: Date,
      default: null,
      index: true,
    },
    remarks: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    webhookEvents: {
      type: [String],
      default: [],
    },
    callbackStatus: {
      type: String,
      enum: CALLBACK_STATUSES,
      default: "NOT_APPLICABLE",
      index: true,
    },
    callbackError: {
      type: String,
      default: "",
      trim: true,
    },
  },
  { timestamps: true }
);

// Partial unique indexes allow null values for offline/cash payments without collision
paymentSchema.index(
  { providerOrderId: 1 },
  { unique: true, partialFilterExpression: { providerOrderId: { $type: "string" } } }
);
paymentSchema.index(
  { providerPaymentId: 1 },
  { unique: true, partialFilterExpression: { providerPaymentId: { $type: "string" } } }
);
paymentSchema.index(
  { receiptNumber: 1 },
  { unique: true, partialFilterExpression: { receiptNumber: { $type: "string" } } }
);

paymentSchema.index({ userId: 1, createdAt: -1 });
paymentSchema.index({ serviceType: 1, serviceReferenceId: 1, paymentStatus: 1 });
paymentSchema.index({ serviceType: 1, serviceReferenceId: 1, paymentStatus: 1, expiresAt: 1 });
paymentSchema.index({ paymentStatus: 1, createdAt: -1 });
paymentSchema.index({ paymentMethod: 1, receivedAt: -1 });

const Payment = mongoose.model("Payment", paymentSchema);

export default Payment;
