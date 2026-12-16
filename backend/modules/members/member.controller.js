import MemberProfile from "./member.model.js";
import User from "../users/user.model.js";
import { Membership } from "../memberships/membership.model.js";
import Payment from "../payments/payment.model.js";
import Notification from "../notifications/notification.model.js";
import Notice from "../notices/notice.model.js";
import Event from "../events/event.model.js";
import { AuditLog } from "../admin/admin.model.js";

const toPublicAdvocate = (profile, userMap, membershipMap) => {
  const uid = profile.userId.toString();
  const user = userMap.get(uid);
  const membership = membershipMap.get(uid);
  const vis = profile.publicVisibility || {};

  return {
    id: profile._id.toString(),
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
    const practiceArea = String(req.query.practiceArea || "").trim();
    const year = Number(req.query.year) || null;

    const filter = {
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
      ];
    }

    const [profiles, total] = await Promise.all([
      MemberProfile.find(filter)
        .sort({ fullName: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      MemberProfile.countDocuments(filter),
    ]);

    const userIds = profiles.map((p) => p.userId);
    const [users, memberships] = await Promise.all([
      User.find({ _id: { $in: userIds }, accountStatus: "active" })
        .select("_id email mobile")
        .lean(),
      Membership.find({ userId: { $in: userIds }, status: "active" })
        .select("userId membershipIdCode")
        .lean(),
    ]);

    const userMap = new Map(users.map((u) => [u._id.toString(), u]));
    const membershipMap = new Map(memberships.map((m) => [m.userId.toString(), m]));

    const members = profiles
      .filter((p) => userMap.has(p.userId.toString()))
      .map((p) => toPublicAdvocate(p, userMap, membershipMap));

    return res.status(200).json({
      success: true,
      message: "Public advocate directory retrieved",
      data: {
        members,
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

const getPublicMemberById = async (req, res, next) => {
  try {
    const profile = await MemberProfile.findOne({
      _id: req.params.id,
      "publicVisibility.showInDirectory": true,
      verificationStatus: "verified",
    }).lean();

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: "Advocate profile not found or is private",
        data: null,
        error: "NOT_FOUND",
      });
    }

    const [user, membership] = await Promise.all([
      User.findOne({ _id: profile.userId, accountStatus: "active" })
        .select("_id email mobile")
        .lean(),
      Membership.findOne({ userId: profile.userId, status: "active" })
        .select("userId membershipIdCode")
        .lean(),
    ]);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Advocate profile unavailable",
        data: null,
        error: "NOT_FOUND",
      });
    }

    const userMap = new Map([[user._id.toString(), user]]);
    const membershipMap = membership ? new Map([[membership.userId.toString(), membership]]) : new Map();

    return res.status(200).json({
      success: true,
      message: "Advocate public profile retrieved",
      data: { member: toPublicAdvocate(profile, userMap, membershipMap) },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const getMyDashboard = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const [profile, activeMembership, pendingPaymentsCount, unreadNotificationsCount, latestNotices, upcomingEvents] =
      await Promise.all([
        MemberProfile.findOne({ userId }).lean(),
        Membership.findOne({ userId }).populate("categoryId", "name renewalFee").sort({ createdAt: -1 }).lean(),
        Payment.countDocuments({ userId, status: { $in: ["created", "pending"] } }),
        Notification.countDocuments({ userId, isRead: false }),
        Notice.find({ status: "published" }).sort({ publishedAt: -1 }).limit(4).lean(),
        Event.find({ status: "published", eventDate: { $gte: new Date() } }).sort({ eventDate: 1 }).limit(3).lean(),
      ]);

    return res.status(200).json({
      success: true,
      message: "Member dashboard data retrieved",
      data: {
        completionPercentage: profile?.completionPercentage || 15,
        verificationStatus: profile?.verificationStatus || "incomplete",
        membership: activeMembership || null,
        pendingPaymentsCount,
        unreadNotificationsCount,
        latestNotices,
        upcomingEvents,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const getMyProfile = async (req, res, next) => {
  try {
    const [user, profile] = await Promise.all([
      User.findById(req.user.id).select("fullName email mobile role accountStatus isEmailVerified").lean(),
      MemberProfile.findOne({ userId: req.user.id }).lean(),
    ]);

    return res.status(200).json({
      success: true,
      message: "Member profile retrieved",
      data: { user, profile },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const updateMyProfile = async (req, res, next) => {
  try {
    const incoming = req.body || {};
    const requiredFields = ["fullName", "enrollmentNumber", "stateBarCouncil"];
    const missingFields = requiredFields.filter(
      (f) => incoming[f] === null || incoming[f] === undefined || String(incoming[f]).trim() === ""
    );

    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Required profile fields are missing",
        data: null,
        error: missingFields,
      });
    }

    let profile = await MemberProfile.findOne({ userId: req.user.id });
    if (!profile) {
      profile = new MemberProfile({ userId: req.user.id });
    }

    profile.fullName = String(incoming.fullName).trim();
    if (incoming.mobile) {
      await User.updateOne(
        { _id: req.user.id },
        { $set: { fullName: profile.fullName, mobile: String(incoming.mobile).trim() } }
      );
    } else {
      await User.updateOne({ _id: req.user.id }, { $set: { fullName: profile.fullName } });
    }

    if (incoming.dateOfBirth) profile.dateOfBirth = new Date(incoming.dateOfBirth);
    if (incoming.address && typeof incoming.address === "object") {
      profile.address = {
        line1: String(incoming.address.line1 || "").trim(),
        city: String(incoming.address.city || "").trim(),
        state: String(incoming.address.state || "").trim(),
        postalCode: String(incoming.address.postalCode || "").trim(),
      };
    }

    if (["Advocate", "Senior Advocate"].includes(incoming.professionalDesignation)) {
      profile.professionalDesignation = incoming.professionalDesignation;
    }

    profile.enrollmentNumber = String(incoming.enrollmentNumber).trim().toUpperCase();
    if (incoming.enrollmentDate) profile.enrollmentDate = new Date(incoming.enrollmentDate);
    if (incoming.enrollmentYear) profile.enrollmentYear = Number(incoming.enrollmentYear);
    profile.stateBarCouncil = String(incoming.stateBarCouncil).trim();
    if (incoming.courtAffiliation !== undefined) profile.courtAffiliation = String(incoming.courtAffiliation).trim();
    if (incoming.chamberAddress !== undefined) profile.chamberAddress = String(incoming.chamberAddress).trim();
    if (Array.isArray(incoming.practiceAreas)) {
      profile.practiceAreas = incoming.practiceAreas.map((p) => String(p).trim()).filter(Boolean);
    }
    if (incoming.experienceYears !== undefined) {
      profile.experienceYears = Math.max(0, Number(incoming.experienceYears) || 0);
    }
    if (incoming.bio !== undefined) profile.bio = String(incoming.bio).trim();

    if (incoming.publicVisibility && typeof incoming.publicVisibility === "object") {
      profile.publicVisibility = {
        showInDirectory: Boolean(incoming.publicVisibility.showInDirectory),
        showPhone: Boolean(incoming.publicVisibility.showPhone),
        showEmail: Boolean(incoming.publicVisibility.showEmail),
        showChamber:
          incoming.publicVisibility.showChamber !== undefined
            ? Boolean(incoming.publicVisibility.showChamber)
            : true,
      };
    }

    if (profile.verificationStatus === "incomplete") {
      profile.verificationStatus = "pending_review";
    }

    await profile.save();

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data: { profile },
      error: null,
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This Bar Enrollment Number is already linked to another account",
        data: null,
        error: ["enrollmentNumber"],
      });
    }
    next(err);
  }
};

const updateMyPhoto = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Profile photo file is required",
        data: null,
        error: ["photo"],
      });
    }

    const profilePhotoUrl = `/uploads/public/avatars/${req.file.filename}`;
    const profile = await MemberProfile.findOneAndUpdate(
      { userId: req.user.id },
      { $set: { profilePhotoUrl } },
      { new: true }
    );

    return res.status(200).json({
      success: true,
      message: "Profile photograph updated",
      data: { profilePhotoUrl, profile },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const adminUpdateDirectoryStatus = async (req, res, next) => {
  try {
    const { showInDirectory, verificationStatus } = req.body || {};
    const profile = await MemberProfile.findById(req.params.id);
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: "Member profile not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    if (typeof showInDirectory === "boolean") {
      profile.publicVisibility.showInDirectory = showInDirectory;
    }
    if (["incomplete", "pending_review", "verified", "rejected"].includes(verificationStatus)) {
      profile.verificationStatus = verificationStatus;
    }

    await profile.save();

    await AuditLog.create({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: "DIRECTORY_VISIBILITY_UPDATED",
      targetCollection: "member_profiles",
      targetId: profile._id.toString(),
      changesSummary: { showInDirectory, verificationStatus },
      ipAddress: req.ip || "",
    });

    return res.status(200).json({
      success: true,
      message: "Directory status updated",
      data: { profile },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const adminGetAllProfiles = async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 15));
    const search = String(req.query.search || "").trim();

    const filter = {};
    if (search) {
      filter.$or = [
        { fullName: { $regex: search, $options: "i" } },
        { enrollmentNumber: { $regex: search, $options: "i" } },
      ];
    }

    const [profiles, total] = await Promise.all([
      MemberProfile.find(filter)
        .populate("userId", "email mobile accountStatus")
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      MemberProfile.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      message: "Member profiles retrieved",
      data: { profiles, total, page, totalPages: Math.ceil(total / limit) || 1 },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

export {
  getPublicDirectory,
  getPublicMemberById,
  getMyDashboard,
  getMyProfile,
  updateMyProfile,
  updateMyPhoto,
  adminUpdateDirectoryStatus,
  adminGetAllProfiles,
};
