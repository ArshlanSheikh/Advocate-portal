import User, { USER_ROLES, MEMBER_PORTAL_ROLES, ADMIN_PORTAL_ROLES } from "./user.model.js";
import MemberProfile from "./userProfile.model.js";
import { Membership } from "../memberships/membership.model.js";
import Payment from "../payments/payment.model.js";
import Notification from "../notifications/notification.model.js";
import Event from "../events/event.model.js";
import { RefreshToken } from "../auth/auth.model.js";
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

// Shared self-service operations

export const getMyDashboard = async (req, res, next) => {
  try {
    const [
      user,
      profile,
      activeMembership,
      pendingPaymentsCount,
      unreadNotificationsCount,
      upcomingEvents,
    ] = await Promise.all([
      User.findById(req.user.id).select("fullName email mobile role accountStatus isEmailVerified").lean(),
      MemberProfile.findOne({ userId: req.user.id }).lean(),
      Membership.findOne({ userId: req.user.id, status: { $in: ["active", "pending"] } })
        .populate("categoryId", "name admissionFee renewalFee durationMonths")
        .lean(),
      Payment.countDocuments({ userId: req.user.id, status: { $in: ["created", "pending"] } }),
      Notification.countDocuments({ userId: req.user.id, isRead: false }),
      Event.find({ status: "published", eventDate: { $gte: new Date() } }).sort({ eventDate: 1 }).limit(3).lean(),
    ]);

    return res.status(200).json({
      success: true,
      message: "Member dashboard overview retrieved",
      data: {
        user,
        profile,
        membership: activeMembership || null,
        pendingPaymentsCount,
        unreadNotificationsCount,
        upcomingEvents,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

export const getMyProfile = async (req, res, next) => {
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

export const updateMyProfile = async (req, res, next) => {
  try {
    const incoming = req.body || {};
    const requiredFields =
      req.user.role === "ADVOCATE"
        ? ["fullName", "enrollmentNumber", "stateBarCouncil"]
        : ["fullName"];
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

    if (incoming.enrollmentNumber) {
      profile.enrollmentNumber = String(incoming.enrollmentNumber).trim().toUpperCase();
    }
    if (incoming.enrollmentDate) profile.enrollmentDate = new Date(incoming.enrollmentDate);
    if (incoming.enrollmentYear) profile.enrollmentYear = Number(incoming.enrollmentYear);
    if (incoming.stateBarCouncil !== undefined) profile.stateBarCouncil = String(incoming.stateBarCouncil).trim();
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

export const updateMyPhoto = async (req, res, next) => {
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

// Public directory queries

export const getPublicDirectory = async (req, res, next) => {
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

export const getPublicMemberById = async (req, res, next) => {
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
      User.findOne({ _id: profile.userId, accountStatus: "active" }).select("_id email mobile").lean(),
      Membership.findOne({ userId: profile.userId, status: "active" }).select("userId membershipIdCode").lean(),
    ]);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Advocate profile is currently unavailable",
        data: null,
        error: "NOT_FOUND",
      });
    }

    const member = toPublicAdvocate(
      profile,
      new Map([[user._id.toString(), user]]),
      membership ? new Map([[membership.userId.toString(), membership]]) : new Map()
    );

    return res.status(200).json({
      success: true,
      message: "Advocate profile retrieved",
      data: { member },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

// Admin user & profile governance

export const getAllUsers = async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));
    const search = String(req.query.search || "").trim();
    const role = String(req.query.role || "").trim();
    const status = String(req.query.status || "").trim();

    const filter = {};
    if (role && role !== "all") filter.role = role;
    if (status && status !== "all") filter.accountStatus = status;
    if (search) {
      filter.$or = [
        { fullName: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
        { mobile: { $regex: search, $options: "i" } },
      ];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
    ]);

    const userIds = users.map((u) => u._id);
    const [profiles, memberships] = await Promise.all([
      MemberProfile.find({ userId: { $in: userIds } })
        .select("userId enrollmentNumber verificationStatus professionalDesignation")
        .lean(),
      Membership.find({ userId: { $in: userIds } })
        .populate("categoryId", "name")
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const profileMap = new Map(profiles.map((p) => [p.userId.toString(), p]));
    const membershipMap = new Map();
    for (const m of memberships) {
      const uid = m.userId.toString();
      if (!membershipMap.has(uid)) membershipMap.set(uid, m);
    }

    const enriched = users.map((u) => {
      const uid = u._id.toString();
      return {
        ...u,
        profile: profileMap.get(uid) || null,
        membership: membershipMap.get(uid) || null,
      };
    });

    return res.status(200).json({
      success: true,
      message: "Users retrieved successfully",
      data: {
        users: enriched,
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

export const getUserById = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id).lean();
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    const [profile, memberships] = await Promise.all([
      MemberProfile.findOne({ userId: user._id }).lean(),
      Membership.find({ userId: user._id }).populate("categoryId", "name").lean(),
    ]);

    return res.status(200).json({
      success: true,
      message: "User details retrieved",
      data: { user, profile, memberships },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

export const updateUserStatus = async (req, res, next) => {
  try {
    const { accountStatus, reason } = req.body || {};
    const allowed = ["active", "suspended", "deactivated"];
    if (!allowed.includes(accountStatus)) {
      return res.status(400).json({
        success: false,
        message: "Invalid account status",
        data: null,
        error: ["accountStatus"],
      });
    }

    const target = await User.findById(req.params.id);
    if (!target) {
      return res.status(404).json({
        success: false,
        message: "User not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    if (ADMIN_PORTAL_ROLES.includes(target.role) && req.user.role !== "SUPER_ADMIN") {
      return res.status(403).json({
        success: false,
        message: "Only Super Admin can modify administrator accounts",
        data: null,
        error: "FORBIDDEN",
      });
    }

    if (target._id.toString() === req.user.id && accountStatus !== "active") {
      return res.status(400).json({
        success: false,
        message: "You cannot deactivate your own active session",
        data: null,
        error: "SELF_DEACTIVATION_BLOCKED",
      });
    }

    const previousStatus = target.accountStatus;
    target.accountStatus = accountStatus;
    await target.save();

    if (accountStatus !== "active") {
      await RefreshToken.updateMany(
        { userId: target._id, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
    }

    await AuditLog.create({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: "USER_STATUS_UPDATED",
      targetCollection: "users",
      targetId: target._id.toString(),
      changesSummary: { previousStatus, nextStatus: accountStatus, reason: reason || "" },
      ipAddress: req.ip || "",
    });

    return res.status(200).json({
      success: true,
      message: "User status updated",
      data: { user: target },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

export const updateUserRole = async (req, res, next) => {
  try {
    const { role, customPermissions } = req.body || {};
    if (!USER_ROLES.includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Invalid role specified",
        data: null,
        error: ["role"],
      });
    }

    const target = await User.findById(req.params.id);
    if (!target) {
      return res.status(404).json({
        success: false,
        message: "User not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    if (target._id.toString() === req.user.id) {
      return res.status(403).json({
        success: false,
        message: "Users cannot modify their own role",
        data: null,
        error: "SELF_ROLE_MODIFICATION_BLOCKED",
      });
    }

    if (req.user.role !== "SUPER_ADMIN") {
      if (ADMIN_PORTAL_ROLES.includes(target.role) || !MEMBER_PORTAL_ROLES.includes(role)) {
        return res.status(403).json({
          success: false,
          message: "Only Super Admin can manage administrator roles",
          data: null,
          error: "FORBIDDEN",
        });
      }
    }

    if (target.role === "SUPER_ADMIN" && role !== "SUPER_ADMIN") {
      const superAdminCount = await User.countDocuments({
        role: "SUPER_ADMIN",
        accountStatus: "active",
      });
      if (superAdminCount <= 1) {
        return res.status(400).json({
          success: false,
          message: "Cannot demote the last active Super Admin",
          data: null,
          error: "LAST_SUPER_ADMIN",
        });
      }
    }

    const previousRole = target.role;
    target.role = role;
    if (req.user.role === "SUPER_ADMIN" && Array.isArray(customPermissions)) {
      target.customPermissions = customPermissions.map((p) => String(p));
    }
    await target.save();

    await AuditLog.create({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: "USER_ROLE_UPDATED",
      targetCollection: "users",
      targetId: target._id.toString(),
      changesSummary: { previousRole, nextRole: role, customPermissions: target.customPermissions },
      ipAddress: req.ip || "",
    });

    return res.status(200).json({
      success: true,
      message: "User role updated",
      data: { user: target },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

export const adminGetAllProfiles = async (req, res, next) => {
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
        .populate("userId", "email mobile role accountStatus")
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

export const adminUpdateDirectoryStatus = async (req, res, next) => {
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
