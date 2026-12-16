import Notice from "../notices/notice.model.js";
import Resource from "../resources/resource.model.js";
import CommitteeMember from "../committee/committee.model.js";
import MemberProfile from "../members/member.model.js";
import GalleryItem from "../gallery/gallery.model.js";
import Event from "../events/event.model.js";
import User from "../users/user.model.js";
import { SiteSetting } from "../admin/admin.model.js";

const getHomepageAggregate = async (_req, res, next) => {
  try {
    const [
      settingsDoc,
      latestNotices,
      resources,
      committeeAll,
      featuredProfiles,
      gallery,
      upcomingEvents,
      registeredMembersCount,
    ] = await Promise.all([
      SiteSetting.findOne({ key: "default" }).lean(),
      Notice.find({ status: "published" }).sort({ isPriority: -1, publishedAt: -1 }).limit(8).lean(),
      Resource.find({ isVisible: true }).sort({ displayOrder: 1 }).limit(10).lean(),
      CommitteeMember.find({ isActive: true, isCurrentTenure: true }).sort({ displayOrder: 1 }).lean(),
      MemberProfile.find({ "publicVisibility.showInDirectory": true, verificationStatus: "verified" })
        .sort({ fullName: 1 })
        .limit(6)
        .select("fullName profilePhotoUrl professionalDesignation enrollmentNumber practiceAreas chamberAddress")
        .lean(),
      GalleryItem.find({ isPublished: true }).sort({ displayOrder: 1 }).limit(7).lean(),
      Event.find({ status: "published", eventDate: { $gte: new Date() } }).sort({ eventDate: 1 }).limit(3).lean(),
      User.countDocuments({ role: "member", accountStatus: "active" }),
    ]);

    const settings = settingsDoc || {
      associationName: "District Bar Association",
      motto: "Justice · Service · Dignity",
      address: "District Court Complex, Chamber Block I, Bhopal, Madhya Pradesh, India",
      phone: "+91-755-248-9100",
      email: "info@districtbarassociation.org",
      officeHours: "Monday – Saturday, 10:00 AM – 5:00 PM",
      establishedYear: 1986,
      heroSlides: [],
      marqueeEnabled: true,
    };

    const marqueeNotices = latestNotices.filter((n) => n.isPriority).slice(0, 5);
    const president = committeeAll.find((c) => c.designation === "President") || null;
    const officeBearers = committeeAll.filter((c) =>
      ["Vice President", "Secretary", "Joint Secretary", "Treasurer"].includes(c.designation)
    );
    const executiveMembers = committeeAll.filter((c) => c.designation === "Executive Member");

    return res.status(200).json({
      success: true,
      message: "Public homepage payload retrieved",
      data: {
        settings,
        heroSlides: settings.heroSlides || [],
        marqueeNotices: marqueeNotices.length ? marqueeNotices : latestNotices.slice(0, 4),
        latestNotices,
        resources,
        committee: { president, officeBearers, executiveMembers },
        featuredMembers: featuredProfiles,
        gallery,
        upcomingEvents,
        stats: {
          registeredAdvocates: registeredMembersCount,
          yearsOfService: new Date().getFullYear() - (settings.establishedYear || 1986),
          committeeCount: committeeAll.length,
        },
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const getAboutPage = async (_req, res, next) => {
  try {
    const settings = await SiteSetting.findOne({ key: "default" }).lean();
    const president = await CommitteeMember.findOne({
      isActive: true,
      isCurrentTenure: true,
      designation: "President",
    }).lean();

    return res.status(200).json({
      success: true,
      message: "About page information retrieved",
      data: {
        associationName: settings?.associationName || "District Bar Association",
        establishedYear: settings?.establishedYear || 1986,
        introduction: settings?.aboutIntroduction || "",
        history: settings?.history || "",
        mission: settings?.mission || "",
        vision: settings?.vision || "",
        objectives: settings?.objectives || [],
        achievements: settings?.achievements || [],
        presidentMessage: settings?.presidentMessage || "",
        president,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

export { getHomepageAggregate, getAboutPage };
