import mongoose from "mongoose";

const resourceSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ["court", "ecourts", "regulatory", "database", "download"],
      default: "court",
    },
    iconKey: { type: String, default: "scales" },
    isExternal: { type: Boolean, default: true },
    isVisible: { type: Boolean, default: true, index: true },
    displayOrder: { type: Number, default: 1, index: true },
  },
  { timestamps: true }
);

const Resource = mongoose.model("Resource", resourceSchema);

export default Resource;
