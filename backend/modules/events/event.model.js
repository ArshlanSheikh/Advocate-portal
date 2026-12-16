import mongoose from "mongoose";

const eventSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    category: { type: String, default: "Seminar", trim: true },
    eventDate: { type: Date, required: true, index: true },
    timeLabel: { type: String, default: "", trim: true },
    venue: { type: String, default: "Main Bar Hall", trim: true },
    description: { type: String, required: true, trim: true },
    coverImageUrl: { type: String, default: "" },
    status: {
      type: String,
      enum: ["draft", "published", "cancelled"],
      default: "published",
      index: true,
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

const Event = mongoose.model("Event", eventSchema);

export default Event;
