import "dotenv/config";
import bcrypt from "bcryptjs";
import connectDB from "./config/db.js";
import User from "./modules/users/user.model.js";
import MemberProfile from "./modules/members/member.model.js";
import { MembershipCategory, Membership } from "./modules/memberships/membership.model.js";
import Notice from "./modules/notices/notice.model.js";
import Resource from "./modules/resources/resource.model.js";
import CommitteeMember from "./modules/committee/committee.model.js";
import GalleryItem from "./modules/gallery/gallery.model.js";
import Event from "./modules/events/event.model.js";
import { SiteSetting } from "./modules/admin/admin.model.js";

export const seedDatabase = async () => {
  const existingSettings = await SiteSetting.findOne({ key: "default" });
  if (!existingSettings) {
    await SiteSetting.create({
      key: "default",
      heroSlides: [
        {
          eyebrow: "Welcome to our association",
          title: "Upholding the dignity of the legal profession.",
          description:
            "A connected community of advocates working together to strengthen justice, professional excellence, and member welfare.",
          imageUrl: "/images/courthouse-exterior.jpg",
          cta1Label: "Explore Association",
          cta1Link: "/about",
          cta2Label: "Membership & Benefits",
          cta2Link: "/membership",
        },
        {
          eyebrow: "Bar Library & Legal Research",
          title: "Comprehensive legal archives and modern e-Courts terminals.",
          description:
            "Access authoritative law reporters, digital judgment databases, and quiet drafting rooms inside Chamber Block I.",
          imageUrl: "/images/law-library.jpg",
          cta1Label: "Official Resources",
          cta1Link: "/resources",
          cta2Label: "Latest Circulars",
          cta2Link: "/notices",
        },
        {
          eyebrow: "Continuing Legal Education",
          title: "Advancing advocacy through workshops and Bar colloquiums.",
          description:
            "Participate in procedural training, digital filing clinics, and citizen legal awareness initiatives across the district.",
          imageUrl: "/images/legal-seminar.jpg",
          cta1Label: "Upcoming Events",
          cta1Link: "/events",
          cta2Label: "Governing Committee",
          cta2Link: "/committee",
        },
      ],
    });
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

  // Seed Super Admin, Admin, Committee Staff, and Featured Advocates
  const staffAccounts = [
    {
      fullName: "Bar Registry Super Admin",
      email: "superadmin@districtbarassociation.org",
      mobile: "+91-755-248-9100",
      passwordPlain: "Admin@12345",
      role: "super_admin",
    },
    {
      fullName: "Bar Secretariat Admin",
      email: "admin@districtbarassociation.org",
      mobile: "+91-755-248-9101",
      passwordPlain: "Admin@12345",
      role: "admin",
    },
    {
      fullName: "Committee Desk Staff",
      email: "staff@districtbarassociation.org",
      mobile: "+91-755-248-9102",
      passwordPlain: "Staff@12345",
      role: "committee_staff",
    },
  ];

  let superAdmin = null;
  for (const acc of staffAccounts) {
    let existing = await User.findOne({ email: acc.email });
    if (!existing) {
      existing = await User.create({
        fullName: acc.fullName,
        email: acc.email,
        mobile: acc.mobile,
        passwordHash: await bcrypt.hash(acc.passwordPlain, 12),
        role: acc.role,
        accountStatus: "active",
        isEmailVerified: true,
      });
    }
    if (acc.role === "super_admin") {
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
    if (!user) {
      user = await User.create({
        fullName: adv.fullName,
        email: adv.email,
        mobile: adv.mobile,
        passwordHash: memberHash,
        role: "member",
        accountStatus: "active",
        isEmailVerified: true,
      });

      await MemberProfile.create({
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

  // Seed Notices
  if ((await Notice.countDocuments()) === 0) {
    const now = Date.now();
    await Notice.insertMany([
      {
        title: "Important General Body Meeting — Chamber Allotment Norms",
        slug: "gbm-chamber-allotment-2026",
        referenceNumber: "DBA/GBM/2026/114",
        category: "general",
        summary: "Agenda, seniority guidelines, and attendance notice for Main Bar Hall at 04:00 PM.",
        content:
          "All Life and Ordinary Members are requested to attend the General Body Meeting on 22 Dec 2026 at 04:00 PM in the Main Bar Hall to review chamber seniority lists and Block II maintenance allocations.",
        thumbnailUrl: "/images/courthouse-exterior.jpg",
        isPriority: true,
        status: "published",
        publishedAt: new Date(now - 1 * 86400000),
        createdBy: superAdmin._id,
      },
      {
        title: "Annual Membership Renewal Announcement (FY 2026–27)",
        slug: "annual-membership-renewal-2026",
        referenceNumber: "DBA/FIN/2026/112",
        category: "welfare",
        summary: "Clear annual dues by 31 Jan 2027 to renew smart Bar ID and library privileges.",
        content:
          "The renewal window for FY 2026–27 annual dues is open until 31 January 2027. Prompt renewal keeps Bar Library borrowing, welfare scheme eligibility, and smart ID gate entry active.",
        thumbnailUrl: "/images/notice-doc-thumb.svg",
        isPriority: true,
        status: "published",
        publishedAt: new Date(now - 2 * 86400000),
        createdBy: superAdmin._id,
      },
      {
        title: "Bar Association Election Schedule & Provisional Voter List",
        slug: "bar-election-schedule-2026",
        referenceNumber: "DBA/ELC/2026/109",
        category: "election",
        summary: "Nomination filing dates, scrutiny window, and polling schedule published by Election Committee.",
        content:
          "The Election Committee has published the provisional voter roll for Term 2026–2028. Objections may be filed at the Secretariat Desk before 24 Dec 2026.",
        thumbnailUrl: "/images/bar-ceremony.jpg",
        isPriority: true,
        status: "published",
        publishedAt: new Date(now - 4 * 86400000),
        createdBy: superAdmin._id,
      },
      {
        title: "Legal Awareness Seminar & Citizen Free Aid Clinic",
        slug: "legal-awareness-seminar-2027",
        referenceNumber: "DBA/CLE/2026/105",
        category: "seminar",
        summary: "Advocates invited to participate in District Legal Aid outreach on 09 Jan 2027.",
        content:
          "Organized jointly with the District Legal Services Authority on 09 Jan 2027. Volunteer advocates are invited to register at the Secretariat.",
        thumbnailUrl: "/images/legal-aid-camp.jpg",
        isPriority: false,
        status: "published",
        publishedAt: new Date(now - 6 * 86400000),
        createdBy: superAdmin._id,
      },
      {
        title: "Winter Court Holiday Announcement & Vacation Roster",
        slug: "winter-court-holiday-2026",
        referenceNumber: "DBA/CRT/2026/101",
        category: "holiday",
        summary: "Official court closure dates and urgent criminal/stay mentioning bench timings.",
        content:
          "Regular courts will observe winter recess from 24 Dec 2026 to 02 Jan 2027. Urgent bail and injunction mentioning desks operate from 10:00 AM to 01:00 PM.",
        thumbnailUrl: "/images/digital-courts.jpg",
        isPriority: false,
        status: "published",
        publishedAt: new Date(now - 8 * 86400000),
        createdBy: superAdmin._id,
      },
      {
        title: "Important Circular for Advocates: e-Filing 3.0 & Library Hours",
        slug: "efiling-library-circular-2026",
        referenceNumber: "DBA/CIR/2026/098",
        category: "circular",
        summary: "Mandatory PDF/A guidelines and extended reading hall hours until 08:30 PM.",
        content:
          "Advocates are advised to use PDF/A compliant filings for e-Courts 3.0. Central Bar Law Library hours have been extended to 08:30 PM on working days.",
        thumbnailUrl: "/images/law-library.jpg",
        isPriority: false,
        status: "published",
        publishedAt: new Date(now - 10 * 86400000),
        createdBy: superAdmin._id,
      },
    ]);
  }

  // Seed 10 Official Resources
  if ((await Resource.countDocuments()) === 0) {
    await Resource.insertMany([
      { title: "Supreme Court", description: "Apex Court judgments, cause lists & official orders.", url: "https://www.sci.gov.in/", category: "court", iconKey: "scales", displayOrder: 1 },
      { title: "High Court", description: "Bench rosters, writ status & registry circulars.", url: "https://hcservices.ecourts.gov.in/", category: "court", iconKey: "courthouse", displayOrder: 2 },
      { title: "District Court", description: "District court complexes, judges & local notices.", url: "https://districts.ecourts.gov.in/", category: "court", iconKey: "building", displayOrder: 3 },
      { title: "e-Courts Services", description: "e-Filing 3.0, e-Pay court fee & VC links.", url: "https://services.ecourts.gov.in/", category: "ecourts", iconKey: "monitor", displayOrder: 4 },
      { title: "Case Status", description: "CNR lookup, scrutiny status & next hearing date.", url: "https://services.ecourts.gov.in/ecourtindia_v6/", category: "ecourts", iconKey: "search", displayOrder: 5 },
      { title: "Cause Lists", description: "Daily & supplementary courtroom cause lists.", url: "https://services.ecourts.gov.in/", category: "ecourts", iconKey: "list", displayOrder: 6 },
      { title: "Bar Council of India", description: "Advocate rules, AIBE circulars & COP norms.", url: "https://www.barcouncilofindia.org/", category: "regulatory", iconKey: "shield", displayOrder: 7 },
      { title: "Legal Services Authority", description: "NALSA, Lok Adalat & legal aid panels.", url: "https://nalsa.gov.in/", category: "regulatory", iconKey: "users", displayOrder: 8 },
      { title: "Legal Databases", description: "India Code Acts, journals & library archives.", url: "https://www.indiacode.nic.in/", category: "database", iconKey: "book", displayOrder: 9 },
      { title: "Important Downloads", description: "Membership forms, ID & welfare PDFs.", url: "/notices", category: "download", iconKey: "download", isExternal: false, displayOrder: 10 },
    ]);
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
