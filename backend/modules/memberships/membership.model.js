import mongoose from "mongoose";

const membershipCategorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: "", trim: true },
    admissionFee: { type: Number, required: true, min: 0 },
    renewalFee: { type: Number, required: true, min: 0 },
    durationMonths: { type: Number, default: 12 }, // null => lifetime
    benefits: { type: [String], default: [] },
    isActive: { type: Boolean, default: true, index: true },
    displayOrder: { type: Number, default: 1 },
  },
  { timestamps: true }
);

const membershipApplicationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: "MembershipCategory", required: true },
    applicationNumber: { type: String, required: true, unique: true },
    supportingDocumentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Document" }],
    declarationAccepted: { type: Boolean, required: true },
    notes: { type: String, default: "", trim: true },
    status: {
      type: String,
      enum: ["draft", "submitted", "under_review", "payment_pending", "approved", "rejected"],
      default: "submitted",
      index: true,
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    reviewRemarks: { type: String, default: "" },
  },
  { timestamps: true }
);

const membershipSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: "MembershipCategory", required: true },
    applicationId: { type: mongoose.Schema.Types.ObjectId, ref: "MembershipApplication", default: null },
    membershipIdCode: { type: String, required: true, unique: true },
    status: {
      type: String,
      enum: ["pending", "active", "expired", "suspended", "revoked"],
      default: "active",
      index: true,
    },
    startDate: { type: Date, required: true },
    expiryDate: { type: Date, default: null, index: true },
    lastRenewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const MembershipCategory = mongoose.model("MembershipCategory", membershipCategorySchema);
export const MembershipApplication = mongoose.model("MembershipApplication", membershipApplicationSchema);
export const Membership = mongoose.model("Membership", membershipSchema);
