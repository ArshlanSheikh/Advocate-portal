import "dotenv/config";
import bcrypt from "bcryptjs";
import connectDB from "./config/db.js";
import User from "./modules/users/user.model.js";
import { normalizeMobile } from "./modules/otp/otp.service.js";
import UserProfile from "./modules/users/userProfile.model.js";
import { MembershipCategory, Membership } from "./modules/memberships/membership.model.js";
import CommitteeMember from "./modules/committee/committee.model.js";
import GalleryItem from "./modules/gallery/gallery.model.js";
import Event from "./modules/events/event.model.js";
import { SiteSetting } from "./modules/users/admin/admin.model.js";

export const seedDatabase = async () => {
  const existingSettings = await SiteSetting.findOne({ key: "default" });
  if (!existingSettings) {
    await SiteSetting.create({ key: "default" });
  }

  // Seed Membership Categories
  if ((await MembershipCategory.countDocuments()) === 0) {
    await MembershipCategory.insertMany([
      {
        name: "Junior Associate",
        slug: "junior-associate",
        description: "For advocates with under 3 years of standing at the Bar.",
        admissionFee: 1500,
        renewalFee: 1200,
        durationMonths: 12,
        benefits: ["Central Law Library Access", "CLE Mentorship & Workshops", "Smart Bar Identity Card"],
        displayOrder: 1,
      },
      {
        name: "Ordinary Member",
        slug: "ordinary-member",
        description: "Standard active membership for practicing advocates.",
        admissionFee: 3500,
        renewalFee: 2400,
        durationMonths: 12,
        benefits: ["General Body Voting Rights", "Chamber Allotment Eligibility", "Welfare & Group Medical Cover"],
        displayOrder: 2,
      },
      {
        name: "Life Member",
        slug: "life-member",
        description: "Permanent lifetime enrollment with full voting & facility rights.",
        admissionFee: 25000,
        renewalFee: 0,
        durationMonths: null,
        benefits: ["Lifetime Library & Gate Access", "Priority Chamber & Parking Registry", "Exempt from Annual Renewals"],
        displayOrder: 3,
      },
    ]);
  }

  // Seed Super Admin, Admin, Practitioner Role Accounts, and Featured Advocates
  const roleAccounts = [
    {
      fullName: "Bar Registry Super Admin",
      email: "superadmin@districtbarassociation.org",
      mobile: "+91-755-248-9100",
      passwordPlain: "Admin@12345",
      role: "SUPER_ADMIN",
    },
    {
      fullName: "Bar Secretariat Admin",
      email: "admin@districtbarassociation.org",
      mobile: "+91-755-248-9101",
      passwordPlain: "Admin@12345",
      role: "ADMIN",
    },
    {
      fullName: "Registered Court Clerk",
      email: "clerk@districtbarassociation.org",
      mobile: "+91-755-248-9102",
      passwordPlain: "Member@12345",
      role: "CLERK",
      designation: "Clerk",
      chamberAddress: "Filing Counter 3, Block I",
    },
    {
      fullName: "Court Precinct Typist",
      email: "typist@districtbarassociation.org",
      mobile: "+91-755-248-9103",
      passwordPlain: "Member@12345",
      role: "TYPIST",
      designation: "Typist",
      chamberAddress: "Typist Booth 12, Court Courtyard",
    },
    {
      fullName: "Authorized Stamp Vendor",
      email: "stampvendor@districtbarassociation.org",
      mobile: "+91-755-248-9104",
      passwordPlain: "Member@12345",
      role: "STAMP_VENDOR",
      designation: "Stamp Vendor",
      chamberAddress: "Stamp Stall 4, Main Gate",
    },
  ];

  let superAdmin = null;
  for (const acc of roleAccounts) {
    let existing = await User.findOne({ email: acc.email });
    const mobileNormalized = normalizeMobile(acc.mobile);
    const conflictingMobile = await User.exists({
      mobileNormalized,
      isMobileVerified: true,
      ...(existing ? { _id: { $ne: existing._id } } : {}),
    });
    if (!existing) {
      existing = await User.create({
        fullName: acc.fullName,
        email: acc.email,
        mobile: acc.mobile,
        mobileNormalized,
        passwordHash: await bcrypt.hash(acc.passwordPlain, 12),
        role: acc.role,
        accountStatus: "active",
        isEmailVerified: true,
        isMobileVerified: !conflictingMobile,
      });
    } else if (!existing.mobileNormalized) {
      existing.mobileNormalized = mobileNormalized;
      if (!conflictingMobile) existing.isMobileVerified = true;
      await existing.save();
    }
    if (acc.designation && !(await UserProfile.exists({ userId: existing._id }))) {
      await UserProfile.create({
        userId: existing._id,
        fullName: acc.fullName,
        professionalDesignation: acc.designation,
        courtAffiliation: "District & Sessions Court",
        chamberAddress: acc.chamberAddress || "",
        publicVisibility: { showInDirectory: true, showPhone: true, showEmail: true, showChamber: true },
        verificationStatus: "verified",
      });
    }
    if (acc.role === "SUPER_ADMIN") {
      superAdmin = existing;
    }
  }

  const ordinaryCat = await MembershipCategory.findOne({ slug: "ordinary-member" });

  const sampleAdvocates = [
    {
      fullName: "Sr. Adv. Rajendra Prasad Verma",
      email: "rp.verma@districtbarassociation.org",
      mobile: "+91-98100-44108",
      enrollmentNumber: "MP/0412/1994",
      designation: "Senior Advocate",
      practiceAreas: ["Constitutional", "Civil"],
      experienceYears: 32,
      chamberAddress: "Chamber 108, Block I",
      photo: "/images/president-portrait.jpg",
      code: "DBA-2026-0104",
    },
    {
      fullName: "Adv. Meenakshi Deshmukh",
      email: "m.deshmukh@districtbarassociation.org",
      mobile: "+91-98101-77214",
      enrollmentNumber: "MP/1182/2002",
      designation: "Advocate",
      practiceAreas: ["Civil"],
      experienceYears: 24,
      chamberAddress: "Chamber 214, Block I",
      photo: "/images/vice-president-portrait.jpg",
      code: "DBA-2026-0419",
    },
    {
      fullName: "Adv. Siddharth Nair",
      email: "siddharth.nair@districtbarassociation.org",
      mobile: "+91-98112-30519",
      enrollmentNumber: "MP/2049/2008",
      designation: "Advocate",
      practiceAreas: ["Criminal", "Constitutional"],
      experienceYears: 18,
      chamberAddress: "Chamber 305, Block II",
      photo: "/images/secretary-portrait.jpg",
      code: "DBA-2026-0842",
    },
    {
      fullName: "Adv. Kavita Subramanian",
      email: "kavita.s@districtbarassociation.org",
      mobile: "+91-98104-61920",
      enrollmentNumber: "MP/1834/2007",
      designation: "Advocate",
      practiceAreas: ["Corporate"],
      experienceYears: 19,
      chamberAddress: "Chamber 119, Block I",
      photo: "/images/treasurer-portrait.jpg",
      code: "DBA-2026-0765",
    },
    {
      fullName: "Adv. Farhan Qureshi",
      email: "farhan.qureshi@districtbarassociation.org",
      mobile: "+91-98711-28412",
      enrollmentNumber: "MP/3110/2012",
      designation: "Advocate",
      practiceAreas: ["Civil"],
      experienceYears: 14,
      chamberAddress: "Chamber 412, Block II",
      photo: "/images/joint-secretary-portrait.jpg",
      code: "DBA-2026-1290",
    },
    {
      fullName: "Adv. Ananya Chatterjee",
      email: "ananya.c@districtbarassociation.org",
      mobile: "+91-98185-90214",
      enrollmentNumber: "MP/2745/2011",
      designation: "Advocate",
      practiceAreas: ["Constitutional"],
      experienceYears: 15,
      chamberAddress: "Chamber 204, Annex",
      photo: "/images/exec-2.svg",
      code: "DBA-2026-1108",
    },
  ];

  const memberHash = await bcrypt.hash("Member@12345", 12);
  for (const adv of sampleAdvocates) {
    let user = await User.findOne({ email: adv.email });
    const advMobileNormalized = normalizeMobile(adv.mobile);
    const conflictingMobile = await User.exists({
      mobileNormalized: advMobileNormalized,
      isMobileVerified: true,
      ...(user ? { _id: { $ne: user._id } } : {}),
    });
    if (!user) {
      user = await User.create({
        fullName: adv.fullName,
        email: adv.email,
        mobile: adv.mobile,
        mobileNormalized: advMobileNormalized,
        passwordHash: memberHash,
        role: "ADVOCATE",
        accountStatus: "active",
        isEmailVerified: true,
        isMobileVerified: !conflictingMobile,
      });

      await UserProfile.create({
        userId: user._id,
        fullName: adv.fullName,
        profilePhotoUrl: adv.photo,
        professionalDesignation: adv.designation,
        enrollmentNumber: adv.enrollmentNumber,
        enrollmentYear: Number(adv.enrollmentNumber.split("/")[2]) || 2010,
        stateBarCouncil: "State Bar Council of Madhya Pradesh",
        courtAffiliation: "District & Sessions Court",
        chamberAddress: adv.chamberAddress,
        practiceAreas: adv.practiceAreas,
        experienceYears: adv.experienceYears,
        publicVisibility: { showInDirectory: true, showPhone: true, showEmail: true, showChamber: true },
        verificationStatus: "verified",
      });

      if (ordinaryCat) {
        await Membership.create({
          userId: user._id,
          categoryId: ordinaryCat._id,
          membershipIdCode: adv.code,
          status: "active",
          startDate: new Date("2026-01-01"),
          expiryDate: new Date("2027-01-31"),
        });
      }
    }
  }

  // Seed Governing Committee
  if ((await CommitteeMember.countDocuments()) === 0) {
    await CommitteeMember.insertMany([
      { fullName: "Sr. Adv. Rajendra Prasad Verma", designation: "President", tenureLabel: "2026-2028", portraitUrl: "/images/president-portrait.jpg", shortBio: "32 years of practice in Constitutional, Civil Appellate, and Administrative Law. Leads Bar-Bench coordination and the Advocates Welfare Trust.", displayOrder: 1 },
      { fullName: "Adv. Meenakshi Deshmukh", designation: "Vice President", tenureLabel: "2026-2028", portraitUrl: "/images/vice-president-portrait.jpg", shortBio: "24 yrs • Commercial & Arbitration", displayOrder: 2 },
      { fullName: "Adv. Siddharth Nair", designation: "Secretary", tenureLabel: "2026-2028", portraitUrl: "/images/secretary-portrait.jpg", shortBio: "18 yrs • Criminal & Writ Practice", displayOrder: 3 },
      { fullName: "Adv. Farhan Qureshi", designation: "Joint Secretary", tenureLabel: "2026-2028", portraitUrl: "/images/joint-secretary-portrait.jpg", shortBio: "14 yrs • Civil & Property Law", displayOrder: 4 },
      { fullName: "Adv. Kavita Subramanian", designation: "Treasurer", tenureLabel: "2026-2028", portraitUrl: "/images/treasurer-portrait.jpg", shortBio: "19 yrs • Taxation & Corporate", displayOrder: 5 },
      { fullName: "Adv. Harishankar Tiwari", designation: "Executive Member", tenureLabel: "2026-2028", portraitUrl: "/images/exec-1.svg", shortBio: "Convenor, Central Law Library", displayOrder: 6 },
      { fullName: "Adv. Ananya Chatterjee", designation: "Executive Member", tenureLabel: "2026-2028", portraitUrl: "/images/exec-2.svg", shortBio: "Convenor, Women Advocates Cell", displayOrder: 7 },
      { fullName: "Adv. Vikramjit S. Gill", designation: "Executive Member", tenureLabel: "2026-2028", portraitUrl: "/images/exec-3.svg", shortBio: "Convenor, Young Lawyers & CLE", displayOrder: 8 },
      { fullName: "Adv. Nandini Rao", designation: "Executive Member", tenureLabel: "2026-2028", portraitUrl: "/images/exec-4.svg", shortBio: "Convenor, e-Courts Helpdesk", displayOrder: 9 },
    ]);
  }

  // Seed Gallery Items
  if ((await GalleryItem.countDocuments()) === 0) {
    await GalleryItem.insertMany([
      { title: "Annual Oath & Senior Counsel Felicitation", category: "ceremony", imageUrl: "/images/bar-ceremony.jpg", caption: "Award Ceremony", collageSpanHint: "c-1", displayOrder: 1 },
      // { title: "Annual Oath & Senior Counsel Felicitation", category: "ceremony", imageUrl: "/images/herobg.jpg", caption: "Award Ceremony", collageSpanHint: "c-1", displayOrder: 1 },
      { title: "CLE Constitutional Lecture", category: "seminar", imageUrl: "/images/legal-seminar.jpg", caption: "Seminar", collageSpanHint: "c-2", displayOrder: 2 },
      { title: "Central Bar Law Library", category: "precinct", imageUrl: "/images/law-library.jpg", caption: "Library", collageSpanHint: "c-3", displayOrder: 3 },
      { title: "Free Legal Aid Camp", category: "outreach", imageUrl: "/images/legal-aid-camp.jpg", caption: "Outreach", collageSpanHint: "c-4", displayOrder: 4 },
      { title: "District & Sessions Court Building", category: "precinct", imageUrl: "/images/courthouse-exterior.jpg", caption: "Precinct", collageSpanHint: "c-5", displayOrder: 5 },
      { title: "Lawyers Complex Atrium", category: "gathering", imageUrl: "/images/modern-atrium.jpg", caption: "Gathering", collageSpanHint: "c-6", displayOrder: 6 },
      { title: "e-Courts & Digital Filing Desk", category: "workshop", imageUrl: "/images/digital-courts.jpg", caption: "Workshop", collageSpanHint: "c-7", displayOrder: 7 },
    ]);
  }

  // Seed Upcoming & Past Events
  if ((await Event.countDocuments()) === 0) {
    const day = 86400000;
    await Event.insertMany([
      { title: "General Body Meeting", category: "Meeting", eventDate: new Date(Date.now() + 8 * day), timeLabel: "04:00 PM", venue: "Main Bar Hall", description: "Discussion of chamber allotment norms and member welfare resolutions.", status: "published", createdBy: superAdmin._id },
      { title: "CLE Legal Awareness Seminar", category: "Seminar", eventDate: new Date(Date.now() + 26 * day), timeLabel: "02:30 PM", venue: "Court Auditorium", description: "Professional learning session on e-Filing 3.0 and digital evidence admissibility.", status: "published", createdBy: superAdmin._id },
      { title: "Advocate Welfare Programme", category: "Welfare", eventDate: new Date(Date.now() + 35 * day), timeLabel: "10:00 AM", venue: "Bar Welfare Wing", description: "Member health screening and Group Medical Insurance enrollment helpdesk.", status: "published", createdBy: superAdmin._id },
      { title: "Constitution Day Felicitation", category: "Ceremony", eventDate: new Date(Date.now() - 18 * day), timeLabel: "11:00 AM", venue: "Court Auditorium", description: "Honored senior practitioners completing 35+ years at the Bar.", status: "published", createdBy: superAdmin._id },
    ]);
  }
};

if (process.argv[1]?.endsWith("seed.js")) {
  connectDB()
    .then(seedDatabase)
    .then(() => {
      console.log("Database seed completed.");
      process.exit(0);
    })
    .catch((err) => {
      console.error("Database seed failed:", err);
      process.exit(1);
    });
}
