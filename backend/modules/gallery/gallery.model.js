import mongoose from "mongoose";

const galleryItemSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ["ceremony", "seminar", "outreach", "precinct", "gathering", "workshop"],
      default: "gathering",
      index: true,
    },
    imageUrl: { type: String, required: true, trim: true },
    caption: { type: String, default: "", trim: true },
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: "Event", default: null },
    collageSpanHint: { type: String, default: "c-2" },
    isPublished: { type: Boolean, default: true, index: true },
    displayOrder: { type: Number, default: 1, index: true },
  },
  { timestamps: true }
);

const GalleryItem = mongoose.model("GalleryItem", galleryItemSchema);

export default GalleryItem;
