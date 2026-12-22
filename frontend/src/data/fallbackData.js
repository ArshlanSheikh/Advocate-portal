// Fallback snapshot matching bar-association-wireframe.html when offline/unseeded
export const FALLBACK_HOMEPAGE = {
  settings: {
    associationName: "District Bar Association",
    motto: "Justice · Service · Dignity",
    address: "District Court Complex, Chamber Block I, Bhopal, Madhya Pradesh, India",
    phone: "+91-755-248-9100",
    email: "info@districtbarassociation.org",
    officeHours: "Monday – Saturday, 10:00 AM – 5:00 PM",
    marqueeEnabled: true,
  },
  committee: {
    president: {
      _id: "c1",
      fullName: "Sr. Adv. Rajendra Prasad Verma",
      designation: "President",
      tenureLabel: "2026-2028",
      portraitUrl: "/images/president-portrait.jpg",
      shortBio: "32 years of practice in Constitutional, Civil Appellate, and Administrative Law. Leads Bar-Bench coordination and the Advocates Welfare Trust.",
    },
    officeBearers: [
      { _id: "c2", fullName: "Adv. Meenakshi Deshmukh", designation: "Vice President", portraitUrl: "/images/vice-president-portrait.jpg", shortBio: "24 yrs • Commercial & Arbitration" },
      { _id: "c3", fullName: "Adv. Siddharth Nair", designation: "Secretary", portraitUrl: "/images/secretary-portrait.jpg", shortBio: "18 yrs • Criminal & Writ Practice" },
      { _id: "c4", fullName: "Adv. Farhan Qureshi", designation: "Joint Secretary", portraitUrl: "/images/joint-secretary-portrait.jpg", shortBio: "14 yrs • Civil & Property Law" },
      { _id: "c5", fullName: "Adv. Kavita Subramanian", designation: "Treasurer", portraitUrl: "/images/treasurer-portrait.jpg", shortBio: "19 yrs • Taxation & Corporate" },
    ],
    executiveMembers: [
      { _id: "c6", fullName: "Adv. Harishankar Tiwari", designation: "Executive Member", portraitUrl: "/images/exec-1.svg", shortBio: "Convenor, Central Law Library" },
      { _id: "c7", fullName: "Adv. Ananya Chatterjee", designation: "Executive Member", portraitUrl: "/images/exec-2.svg", shortBio: "Convenor, Women Advocates Cell" },
      { _id: "c8", fullName: "Adv. Vikramjit S. Gill", designation: "Executive Member", portraitUrl: "/images/exec-3.svg", shortBio: "Convenor, Young Lawyers & CLE" },
      { _id: "c9", fullName: "Adv. Nandini Rao", designation: "Executive Member", portraitUrl: "/images/exec-4.svg", shortBio: "Convenor, e-Courts Helpdesk" },
    ],
  },
  featuredUsers: [
    { _id: "m1", role: "ADVOCATE", fullName: "Sr. Adv. Rajendra Prasad Verma", enrollmentNumber: "MP/0412/1994", practiceAreas: ["Constitutional"], profilePhotoUrl: "/images/president-portrait.jpg", chamberAddress: "Chamber 108, Block I" },
    { _id: "m2", role: "ADVOCATE", fullName: "Adv. Meenakshi Deshmukh", enrollmentNumber: "MP/1182/2002", practiceAreas: ["Civil"], profilePhotoUrl: "/images/vice-president-portrait.jpg", chamberAddress: "Chamber 214, Block I" },
    { _id: "m3", role: "ADVOCATE", fullName: "Adv. Siddharth Nair", enrollmentNumber: "MP/2049/2008", practiceAreas: ["Criminal"], profilePhotoUrl: "/images/secretary-portrait.jpg", chamberAddress: "Chamber 305, Block II" },
    { _id: "m4", role: "ADVOCATE", fullName: "Adv. Kavita Subramanian", enrollmentNumber: "MP/1834/2007", practiceAreas: ["Corporate"], profilePhotoUrl: "/images/treasurer-portrait.jpg", chamberAddress: "Chamber 119, Block I" },
    { _id: "m5", role: "ADVOCATE", fullName: "Adv. Farhan Qureshi", enrollmentNumber: "MP/3110/2012", practiceAreas: ["Civil"], profilePhotoUrl: "/images/joint-secretary-portrait.jpg", chamberAddress: "Chamber 412, Block II" },
    { _id: "m6", role: "ADVOCATE", fullName: "Adv. Ananya Chatterjee", enrollmentNumber: "MP/2745/2011", practiceAreas: ["Constitutional"], profilePhotoUrl: "/images/exec-2.svg", chamberAddress: "Chamber 204, Annex" },
  ],
  gallery: [
    { _id: "g1", title: "Annual Oath & Senior Counsel Felicitation", caption: "Award Ceremony", imageUrl: "/images/bar-ceremony.jpg", collageSpanHint: "c-1" },
    // { _id: "g1", title: "Annual Oath & Senior Counsel Felicitation", caption: "Award Ceremony", imageUrl: "/images/herobg.jpg", collageSpanHint: "c-1" },
    { _id: "g2", title: "CLE Constitutional Lecture", caption: "Seminar", imageUrl: "/images/legal-seminar.jpg", collageSpanHint: "c-2" },
    { _id: "g3", title: "Central Bar Law Library", caption: "Library", imageUrl: "/images/law-library.jpg", collageSpanHint: "c-3" },
    { _id: "g4", title: "Free Legal Aid Camp", caption: "Outreach", imageUrl: "/images/legal-aid-camp.jpg", collageSpanHint: "c-4" },
    { _id: "g5", title: "District & Sessions Court Building", caption: "Precinct", imageUrl: "/images/courthouse-exterior.jpg", collageSpanHint: "c-5" },
    { _id: "g6", title: "Lawyers Complex Atrium", caption: "Gathering", imageUrl: "/images/modern-atrium.jpg", collageSpanHint: "c-6" },
    { _id: "g7", title: "e-Courts & Digital Filing Desk", caption: "Workshop", imageUrl: "/images/digital-courts.jpg", collageSpanHint: "c-7" },
  ],
  upcomingEvents: [
    { _id: "e1", title: "General Body Meeting", eventDate: "2026-12-22", venue: "Main Bar Hall", description: "Discussion of chamber allotment norms and member welfare resolutions." },
    { _id: "e2", title: "CLE Legal Awareness Seminar", eventDate: "2027-01-09", venue: "Court Auditorium", description: "Professional learning session on e-Filing 3.0 and digital evidence admissibility." },
    { _id: "e3", title: "Advocate Welfare Programme", eventDate: "2027-01-18", venue: "Bar Welfare Wing", description: "Member health screening and Group Medical Insurance enrollment helpdesk." },
  ],
  stats: { registeredUsers: 1850, yearsOfService: 40, committeeCount: 15 },
};
