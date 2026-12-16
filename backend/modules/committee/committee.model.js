import mongoose from "mongoose";

const committeeMemberSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    designation: {
      type: String,
      enum: ["President", "Vice President", "Secretary", "Joint Secretary", "Treasurer", "Executive Member"],
      required: true,
    },
    tenureLabel: { type: String, default: "2026-2028", trim: true },
    isCurrentTenure: { type: Boolean, default: true, index: true },
    portraitUrl: { type: String, default: "" },
    shortBio: { type: String, default: "", trim: true },
    linkedMemberProfileId: { type: mongoose.Schema.Types.ObjectId, ref: "MemberProfile", default: null },
    displayOrder: { type: Number, default: 1, index: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const CommitteeMember = mongoose.model("CommitteeMember", committeeMemberSchema);

export default CommitteeMember;
