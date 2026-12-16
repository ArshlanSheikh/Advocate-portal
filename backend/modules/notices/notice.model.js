import mongoose from "mongoose";

const noticeSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    referenceNumber: { type: String, sparse: true, unique: true, trim: true },
    category: {
      type: String,
      enum: ["general", "court", "election", "seminar", "holiday", "welfare", "circular"],
      default: "general",
      index: true,
    },
    summary: { type: String, required: true, trim: true },
    content: { type: String, required: true, trim: true },
    thumbnailUrl: { type: String, default: "" },
    attachmentUrl: { type: String, default: "" },
    isPriority: { type: Boolean, default: false, index: true },
    status: {
      type: String,
      enum: ["draft", "published", "archived"],
      default: "draft",
      index: true,
    },
    publishedAt: { type: Date, default: null, index: true },
    scheduledFor: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

noticeSchema.index({ status: 1, publishedAt: -1 });

const Notice = mongoose.model("Notice", noticeSchema);

export default Notice;
