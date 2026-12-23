import User, { USER_PORTAL_ROLES } from "../user.model.js";
import UserProfile from "../userProfile.model.js";
import { Membership } from "../../memberships/membership.model.js";
import CommitteeMember from "../../committee/committee.model.js";
import GalleryItem from "../../gallery/gallery.model.js";
import Event from "../../events/event.model.js";
import { SiteSetting } from "../admin/admin.model.js";

const getHomepageAggregate = async (_req, res, next) => {
  try {
    const [
      settingsDoc,
      committeeAll,
      featuredProfiles,
      gallery,
      upcomingEvents,
      registeredUsersCount,
    ] = await Promise.all([
      SiteSetting.findOne({ key: "default" }).lean(),
      CommitteeMember.find({ isActive: true, isCurrentTenure: true }).sort({ displayOrder: 1 }).lean(),
      UserProfile.find({ "publicVisibility.showInDirectory": true, verificationStatus: "verified" })
        .sort({ fullName: 1 })
        .limit(6)
        .populate("userId", "role accountStatus")
        .select("userId fullName profilePhotoUrl professionalDesignation enrollmentNumber practiceAreas chamberAddress")
        .lean(),
      GalleryItem.find({ isPublished: true }).sort({ displayOrder: 1 }).limit(7).lean(),
      Event.find({ status: "published", eventDate: { $gte: new Date() } }).sort({ eventDate: 1 }).limit(3).lean(),
      User.countDocuments({ role: { $in: USER_PORTAL_ROLES }, accountStatus: "active" }),
    ]);

    const settings = settingsDoc || {
      associationName: "District Bar Association",
      motto: "Justice · Service · Dignity",
      address: "District Court Complex, Chamber Block I, Bhopal, Madhya Pradesh, India",
      phone: "+91-755-248-9100",
      email: "info@districtbarassociation.org",
      officeHours: "Monday – Saturday, 10:00 AM – 5:00 PM",
      establishedYear: 1986,
      marqueeEnabled: true,
    };

    const president = committeeAll.find((c) => c.designation === "President") || null;
    const officeBearers = committeeAll.filter((c) =>
      ["Vice President", "Secretary", "Joint Secretary", "Treasurer"].includes(c.designation)
    );
    const executiveMembers = committeeAll.filter((c) => c.designation === "Executive Member");

    const featuredUsers = featuredProfiles
      .filter((p) => p.userId?.accountStatus === "active")
      .map((p) => ({
        _id: p._id,
        id: p._id.toString(),
        role: p.userId?.role || null,
        fullName: p.fullName,
        profilePhotoUrl: p.profilePhotoUrl,
        professionalDesignation: p.professionalDesignation,
        enrollmentNumber: p.enrollmentNumber,
        practiceAreas: p.practiceAreas,
        chamberAddress: p.chamberAddress,
      }));

    return res.status(200).json({
      success: true,
      message: "Public homepage payload retrieved",
      data: {
        settings,
        committee: { president, officeBearers, executiveMembers },
        featuredUsers,
        gallery,
        upcomingEvents,
        stats: {
          registeredUsers: registeredUsersCount,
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

const toPublicDirectoryUser = (profile, userMap, membershipMap) => {
  const uid = profile.userId.toString();
  const user = userMap.get(uid);
  const membership = membershipMap.get(uid);
  const vis = profile.publicVisibility || {};

  return {
    id: profile._id.toString(),
    userId: uid,
    role: user?.role || null,
    fullName: profile.fullName,
    profilePhotoUrl: profile.profilePhotoUrl || "",
    professionalDesignation: profile.professionalDesignation,
    enrollmentNumber: profile.enrollmentNumber || "",
    enrollmentYear: profile.enrollmentYear,
    stateBarCouncil: profile.stateBarCouncil,
    courtAffiliation: profile.courtAffiliation,
    practiceAreas: profile.practiceAreas || [],
    experienceYears: profile.experienceYears || 0,
    bio: profile.bio || "",
    membershipIdCode: membership?.membershipIdCode || null,
    chamberAddress: vis.showChamber ? profile.chamberAddress || "" : "",
    email: vis.showEmail && user ? user.email : null,
    phone: vis.showPhone && user ? user.mobile : null,
  };
};

const getPublicDirectory = async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(48, Math.max(1, Number(req.query.limit) || 12));
    const search = String(req.query.search || "").trim();
    const roleFilter = String(req.query.role || "").trim().toUpperCase();
    const practiceArea = String(req.query.practiceArea || "").trim();
    const year = Number(req.query.year) || null;

    const userFilter = {
      role: roleFilter && roleFilter !== "ALL" && USER_PORTAL_ROLES.includes(roleFilter)
        ? roleFilter
        : { $in: USER_PORTAL_ROLES },
      accountStatus: "active",
    };

    const eligibleUserIds = await User.find(userFilter).distinct("_id");

    const filter = {
      userId: { $in: eligibleUserIds },
      "publicVisibility.showInDirectory": true,
      verificationStatus: "verified",
    };

    if (practiceArea && practiceArea !== "all") {
      filter.practiceAreas = practiceArea;
    }
    if (year) {
      filter.enrollmentYear = year;
    }
    if (search) {
      filter.$or = [
        { fullName: { $regex: search, $options: "i" } },
        { enrollmentNumber: { $regex: search, $options: "i" } },
        { chamberAddress: { $regex: search, $options: "i" } },
        { courtAffiliation: { $regex: search, $options: "i" } },
      ];
    }

    const [profiles, total] = await Promise.all([
      UserProfile.find(filter)
        .sort({ fullName: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      UserProfile.countDocuments(filter),
    ]);

    const userIds = profiles.map((p) => p.userId);
    const [users, memberships] = await Promise.all([
      User.find({ _id: { $in: userIds }, accountStatus: "active" })
        .select("_id email mobile role")
        .lean(),
      Membership.find({ userId: { $in: userIds }, status: "active" })
        .select("userId membershipIdCode")
        .lean(),
    ]);

    const userMap = new Map(users.map((u) => [u._id.toString(), u]));
    const membershipMap = new Map(memberships.map((m) => [m.userId.toString(), m]));

    const directoryUsers = profiles
      .filter((p) => userMap.has(p.userId.toString()))
      .map((p) => toPublicDirectoryUser(p, userMap, membershipMap));

    return res.status(200).json({
      success: true,
      message: "Public user directory retrieved",
      data: {
        users: directoryUsers,
        total,
        page,
        totalPages: Math.ceil(total / limit) || 1,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const getPublicUserById = async (req, res, next) => {
  try {
    const profile = await UserProfile.findOne({
      _id: req.params.id,
      "publicVisibility.showInDirectory": true,
      verificationStatus: "verified",
    }).lean();

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: "User profile not found or is private",
        data: null,
        error: "NOT_FOUND",
      });
    }

    const [user, membership] = await Promise.all([
      User.findOne({ _id: profile.userId, role: { $in: USER_PORTAL_ROLES }, accountStatus: "active" })
        .select("_id email mobile role")
        .lean(),
      Membership.findOne({ userId: profile.userId, status: "active" })
        .select("userId membershipIdCode")
        .lean(),
    ]);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User profile is currently unavailable",
        data: null,
        error: "NOT_FOUND",
      });
    }

    const publicUser = toPublicDirectoryUser(
      profile,
      new Map([[user._id.toString(), user]]),
      membership ? new Map([[membership.userId.toString(), membership]]) : new Map()
    );

    return res.status(200).json({
      success: true,
      message: "User directory profile retrieved",
      data: { user: publicUser },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

export { getHomepageAggregate, getAboutPage, getPublicDirectory, getPublicUserById };
