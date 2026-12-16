import mongoose from "mongoose";

const memberProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    profilePhotoUrl: {
      type: String,
      default: "",
    },
    dateOfBirth: {
      type: Date,
      default: null,
    },
    address: {
      line1: { type: String, default: "", trim: true },
      city: { type: String, default: "", trim: true },
      state: { type: String, default: "", trim: true },
      postalCode: { type: String, default: "", trim: true },
    },
    professionalDesignation: {
      type: String,
      enum: ["Advocate", "Senior Advocate"],
      default: "Advocate",
    },
    enrollmentNumber: {
      type: String,
      uppercase: true,
      trim: true,
      sparse: true,
      unique: true,
    },
    enrollmentDate: {
      type: Date,
      default: null,
    },
    enrollmentYear: {
      type: Number,
      default: null,
      index: true,
    },
    stateBarCouncil: {
      type: String,
      default: "State Bar Council",
      trim: true,
    },
    courtAffiliation: {
      type: String,
      default: "District & Sessions Court",
      trim: true,
    },
    chamberAddress: {
      type: String,
      default: "",
      trim: true,
    },
    practiceAreas: {
      type: [String],
      default: [],
      index: true,
    },
    experienceYears: {
      type: Number,
      min: 0,
      default: 0,
    },
    bio: {
      type: String,
      maxlength: 800,
      default: "",
      trim: true,
    },
    publicVisibility: {
      showInDirectory: { type: Boolean, default: false },
      showPhone: { type: Boolean, default: false },
      showEmail: { type: Boolean, default: false },
      showChamber: { type: Boolean, default: true },
    },
    verificationStatus: {
      type: String,
      enum: ["incomplete", "pending_review", "verified", "rejected"],
      default: "incomplete",
      index: true,
    },
    completionPercentage: {
      type: Number,
      default: 15,
    },
  },
  { timestamps: true }
);

memberProfileSchema.pre("save", function computeCompletion(next) {
  const checks = [
    Boolean(this.fullName),
    Boolean(this.profilePhotoUrl),
    Boolean(this.enrollmentNumber),
    Boolean(this.stateBarCouncil),
    Boolean(this.courtAffiliation),
    Boolean(this.chamberAddress),
    Array.isArray(this.practiceAreas) && this.practiceAreas.length > 0,
    Boolean(this.address?.city),
  ];
  const score = Math.round((checks.filter(Boolean).length / checks.length) * 100);
  this.completionPercentage = Math.max(15, score);
  if (this.enrollmentDate && !this.enrollmentYear) {
    this.enrollmentYear = new Date(this.enrollmentDate).getFullYear();
  }
  next();
});

memberProfileSchema.index({ "publicVisibility.showInDirectory": 1, verificationStatus: 1, fullName: 1 });

const MemberProfile = mongoose.model("MemberProfile", memberProfileSchema);

export default MemberProfile;
