import mongoose from "mongoose";

const auditLogSchema = new mongoose.Schema(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    actorRole: {
      type: String,
      required: true,
    },
    action: {
      type: String,
      required: true,
      index: true,
    },
    targetCollection: {
      type: String,
      required: true,
    },
    targetId: {
      type: String,
      required: true,
    },
    changesSummary: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    ipAddress: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

const siteSettingSchema = new mongoose.Schema(
  {
    key: { type: String, default: "default", unique: true },
    associationName: { type: String, default: "District Bar Association" },
    motto: { type: String, default: "Justice · Service · Dignity" },
    address: { type: String, default: "District Court Complex, Chamber Block I, Bhopal, Madhya Pradesh, India" },
    phone: { type: String, default: "+91-755-248-9100" },
    email: { type: String, default: "info@districtbarassociation.org" },
    officeHours: { type: String, default: "Monday – Saturday, 10:00 AM – 5:00 PM" },
    establishedYear: { type: Number, default: 1986 },
    aboutIntroduction: {
      type: String,
      default:
        "The District Bar Association is a professional body representing advocates practising before the district and sessions courts.",
    },
    history: {
      type: String,
      default:
        "Founded in 1986, the Association has grown to over 1,850 enrolled advocates, maintaining a central reference law library and championing member welfare.",
    },
    mission: {
      type: String,
      default: "To uphold the dignity of the legal profession, foster Bar-Bench harmony, and support member welfare.",
    },
    vision: {
      type: String,
      default: "An accessible, transparent, and digitally empowered legal fraternity serving justice.",
    },
    objectives: {
      type: [String],
      default: [
        "Advocate welfare & group medical support",
        "Continuing legal education & library modernization",
        "Member representation & chamber stewardship",
        "Free citizen legal aid & access to justice",
      ],
    },
    achievements: {
      type: [String],
      default: [
        "Over 1,850 active enrolled advocates",
        "Digital e-Filing 3.0 & e-Courts assistance desk",
        "Annual free legal awareness & Lok Adalat clinics",
      ],
    },
    presidentMessage: {
      type: String,
      default:
        "An independent, scholarly, and well-supported Bar is the cornerstone of constitutional justice. Our digital portal unifies member services, circulars, and transparent governance.",
    },
    marqueeEnabled: { type: Boolean, default: true },
    heroSlides: {
      type: [
        {
          eyebrow: String,
          title: String,
          description: String,
          imageUrl: String,
          cta1Label: String,
          cta1Link: String,
          cta2Label: String,
          cta2Link: String,
        },
      ],
      default: [],
    },
  },
  { timestamps: true }
);

export const AuditLog = mongoose.model("AuditLog", auditLogSchema);
export const SiteSetting = mongoose.model("SiteSetting", siteSettingSchema);
