import User, { USER_PORTAL_ROLES } from "../user.model.js";
import UserProfile from "../userProfile.model.js";
import { Membership } from "../../memberships/membership.model.js";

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

export { getPublicDirectory, getPublicUserById };
