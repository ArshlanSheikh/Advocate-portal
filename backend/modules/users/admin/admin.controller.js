import User, { USER_ROLES, USER_PORTAL_ROLES, ADMIN_PORTAL_ROLES } from "../user.model.js";
import UserProfile from "../userProfile.model.js";
import { Membership, MembershipApplication } from "../../memberships/membership.model.js";
import { RefreshToken } from "../../auth/auth.model.js";
import Payment from "../../payments/payment.model.js";
import Event from "../../events/event.model.js";
import { AuditLog, SiteSetting } from "./admin.model.js";
import {
  normalizeEmail,
  normalizeMobile,
  isValidEmail,
  isValidMobile,
} from "../../otp/otp.service.js";

const ALLOWED_ACCOUNT_STATUSES = ["pending_verification", "active", "rejected", "suspended", "deactivated"];
const APPROVED_USER_STATUSES = ["active", "suspended", "deactivated"];
const DESIGNATION_BY_ROLE = {
  ADVOCATE: "Advocate",
  CLERK: "Clerk",
  TYPIST: "Typist",
  STAMP_VENDOR: "Stamp Vendor",
};

const resolveApplicationStatus = (user) => {
  if (user.applicationStatus && user.applicationStatus !== "NONE") {
    return user.applicationStatus;
  }
  if (user.accountStatus === "pending_verification") return "PENDING";
  if (user.accountStatus === "rejected") return "REJECTED";
  return "APPROVED";
};

const enrichUserRecords = async (users) => {
  const userIds = users.map((u) => u._id);
  const [profiles, memberships] = await Promise.all([
    UserProfile.find({ userId: { $in: userIds } })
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

  return users.map((u) => {
    const uid = u._id.toString();
    return {
      ...u,
      profile: profileMap.get(uid) || null,
      membership: membershipMap.get(uid) || null,
    };
  });
};

const revokeUserSessions = async (userId) => {
  await RefreshToken.updateMany(
    { userId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
};

const checkAdminTargetGuard = (target, actor) => {
  if (ADMIN_PORTAL_ROLES.includes(target.role) && actor.role !== "SUPER_ADMIN") {
    return {
      status: 403,
      message: "Only Super Admin can modify administrator accounts",
      error: "FORBIDDEN",
    };
  }
  return null;
};

const getAllUsers = async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));
    const search = String(req.query.search || "").trim();
    const role = String(req.query.role || "").trim();
    const status = String(req.query.status || "").trim();

    // Admin -> Users displays approved/active user accounts only, keeping pending/rejected applications separate
    const filter = {
      accountStatus:
        status && APPROVED_USER_STATUSES.includes(status)
          ? status
          : { $in: APPROVED_USER_STATUSES },
    };

    if (role && role !== "all") filter.role = role;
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

    const enriched = await enrichUserRecords(users);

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

const getRegistrationApplications = async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const search = String(req.query.search || "").trim();
    const role = String(req.query.role || "").trim();
    const status = String(req.query.status || "all").trim().toUpperCase();

    const conditions = [
      {
        $or: [
          { applicationStatus: { $in: ["PENDING", "APPROVED", "REJECTED"] } },
          { accountStatus: { $in: ["pending_verification", "rejected"] } },
        ],
      },
    ];

    if (status === "PENDING") {
      conditions.push({
        $or: [{ applicationStatus: "PENDING" }, { accountStatus: "pending_verification" }],
      });
    } else if (status === "APPROVED") {
      conditions.push({ applicationStatus: "APPROVED" });
    } else if (status === "REJECTED") {
      conditions.push({
        $or: [{ applicationStatus: "REJECTED" }, { accountStatus: "rejected" }],
      });
    }

    if (role && role !== "all") {
      conditions.push({ $or: [{ requestedRole: role }, { role }] });
    }

    if (search) {
      conditions.push({
        $or: [
          { fullName: { $regex: search, $options: "i" } },
          { email: { $regex: search, $options: "i" } },
          { mobile: { $regex: search, $options: "i" } },
        ],
      });
    }

    const filter = conditions.length === 1 ? conditions[0] : { $and: conditions };

    const [rows, total] = await Promise.all([
      User.find(filter)
        .populate("approvalMetadata.reviewedBy", "fullName email role")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
    ]);

    const enriched = await enrichUserRecords(rows);
    const applications = enriched.map((u) => ({
      ...u,
      applicationStatus: resolveApplicationStatus(u),
    }));

    return res.status(200).json({
      success: true,
      message: "User registration applications retrieved successfully",
      data: {
        applications,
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

const getRegistrationApplicationById = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id)
      .populate("approvalMetadata.reviewedBy", "fullName email role")
      .lean();
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Registration application not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    const profile = await UserProfile.findOne({ userId: user._id }).lean();

    return res.status(200).json({
      success: true,
      message: "Registration application details retrieved",
      data: {
        application: {
          ...user,
          applicationStatus: resolveApplicationStatus(user),
        },
        profile: profile || null,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const getUserById = async (req, res, next) => {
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
      UserProfile.findOne({ userId: user._id }).lean(),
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

const approveRegistration = async (req, res, next) => {
  try {
    const target = await User.findById(req.params.id);
    if (!target) {
      return res.status(404).json({
        success: false,
        message: "User not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    const guardErr = checkAdminTargetGuard(target, req.user);
    if (guardErr) {
      return res.status(guardErr.status).json({
        success: false,
        message: guardErr.message,
        data: null,
        error: guardErr.error,
      });
    }

    const previousStatus = target.accountStatus;
    const previousRole = target.role;

    const requestedApprovedRole = req.body?.approvedRole || req.body?.role;
    let resolvedRole = target.requestedRole || target.role || "ADVOCATE";

    if (requestedApprovedRole) {
      const normalizedRole = String(requestedApprovedRole).trim().toUpperCase();
      if (!USER_ROLES.includes(normalizedRole)) {
        return res.status(400).json({
          success: false,
          message: "Invalid role specified for approval",
          data: null,
          error: ["approvedRole"],
        });
      }
      if (ADMIN_PORTAL_ROLES.includes(normalizedRole) && req.user.role !== "SUPER_ADMIN") {
        return res.status(403).json({
          success: false,
          message: "Only Super Admin can assign administrative roles",
          data: null,
          error: "FORBIDDEN",
        });
      }
      resolvedRole = normalizedRole;
    }

    target.role = resolvedRole;
    target.accountStatus = "active";
    target.applicationStatus = "APPROVED";
    target.approvalMetadata = {
      reviewedBy: req.user.id,
      reviewedAt: new Date(),
      rejectionReason: "",
    };
    await target.save();

    if (DESIGNATION_BY_ROLE[resolvedRole]) {
      await UserProfile.updateOne(
        { userId: target._id },
        { $set: { professionalDesignation: DESIGNATION_BY_ROLE[resolvedRole] } }
      );
    }

    await AuditLog.create({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: "USER_REGISTRATION_APPROVED",
      targetCollection: "users",
      targetId: target._id.toString(),
      changesSummary: {
        previousStatus,
        nextStatus: "active",
        applicationStatus: "APPROVED",
        previousRole,
        requestedRole: target.requestedRole,
        approvedRole: resolvedRole,
      },
      ipAddress: req.ip || "",
    });

    return res.status(200).json({
      success: true,
      message: "User account approved and activated",
      data: { user: target },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const rejectRegistration = async (req, res, next) => {
  try {
    const reason = String(req.body?.reason || "").trim();
    const target = await User.findById(req.params.id);
    if (!target) {
      return res.status(404).json({
        success: false,
        message: "User not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    const guardErr = checkAdminTargetGuard(target, req.user);
    if (guardErr) {
      return res.status(guardErr.status).json({
        success: false,
        message: guardErr.message,
        data: null,
        error: guardErr.error,
      });
    }

    if (target._id.toString() === req.user.id) {
      return res.status(400).json({
        success: false,
        message: "You cannot reject your own active account",
        data: null,
        error: "SELF_DEACTIVATION_BLOCKED",
      });
    }

    const previousStatus = target.accountStatus;
    target.accountStatus = "rejected";
    target.applicationStatus = "REJECTED";
    target.approvalMetadata = {
      reviewedBy: req.user.id,
      reviewedAt: new Date(),
      rejectionReason: reason,
    };
    await target.save();

    await revokeUserSessions(target._id);

    await AuditLog.create({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: "USER_REGISTRATION_REJECTED",
      targetCollection: "users",
      targetId: target._id.toString(),
      changesSummary: {
        previousStatus,
        nextStatus: "rejected",
        applicationStatus: "REJECTED",
        reason,
      },
      ipAddress: req.ip || "",
    });

    return res.status(200).json({
      success: true,
      message: "User registration rejected",
      data: { user: target },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const updateUserStatus = async (req, res, next) => {
  try {
    const { accountStatus, reason } = req.body || {};
    if (!ALLOWED_ACCOUNT_STATUSES.includes(accountStatus)) {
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

    const guardErr = checkAdminTargetGuard(target, req.user);
    if (guardErr) {
      return res.status(guardErr.status).json({
        success: false,
        message: guardErr.message,
        data: null,
        error: guardErr.error,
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
    if (accountStatus === "active" || accountStatus === "rejected") {
      target.approvalMetadata = {
        reviewedBy: req.user.id,
        reviewedAt: new Date(),
        rejectionReason: accountStatus === "rejected" ? String(reason || "").trim() : "",
      };
    }
    await target.save();

    if (accountStatus !== "active") {
      await revokeUserSessions(target._id);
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

const updateUserRole = async (req, res, next) => {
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
      if (ADMIN_PORTAL_ROLES.includes(target.role) || !USER_PORTAL_ROLES.includes(role)) {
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

    if (previousRole !== role) {
      await revokeUserSessions(target._id);
    }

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
      UserProfile.find(filter)
        .populate("userId", "email mobile role accountStatus")
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      UserProfile.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      message: "User profiles retrieved",
      data: { profiles, total, page, totalPages: Math.ceil(total / limit) || 1 },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const adminUpdateDirectoryStatus = async (req, res, next) => {
  try {
    const { showInDirectory, verificationStatus } = req.body || {};
    const profile = await UserProfile.findById(req.params.id);
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: "User profile not found",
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
      targetCollection: "user_profiles",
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

const getAdminOverview = async (_req, res, next) => {
  try {
    const [
      totalUsers,
      activeMemberships,
      pendingApplications,
      expiredMemberships,
      verifiedRevenueAgg,
      pendingPayments,
      latestRegistrations,
      upcomingEvents,
    ] = await Promise.all([
      User.countDocuments({ role: { $in: USER_PORTAL_ROLES } }),
      Membership.countDocuments({ status: "active" }),
      MembershipApplication.countDocuments({ status: { $in: ["submitted", "under_review", "payment_pending"] } }),
      Membership.countDocuments({ status: "expired" }),
      Payment.aggregate([
        { $match: { status: "verified" } },
        { $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } },
      ]),
      Payment.countDocuments({ status: { $in: ["created", "pending"] } }),
      User.find({ role: { $in: USER_PORTAL_ROLES } })
        .sort({ createdAt: -1 })
        .limit(5)
        .select("fullName email role accountStatus createdAt")
        .lean(),
      Event.find({ status: "published", eventDate: { $gte: new Date() } }).sort({ eventDate: 1 }).limit(5).lean(),
    ]);

    const revenueStats = verifiedRevenueAgg[0] || { total: 0, count: 0 };

    return res.status(200).json({
      success: true,
      message: "Admin overview metrics retrieved",
      data: {
        stats: {
          totalUsers,
          activeMemberships,
          pendingApplications,
          expiredMemberships,
          totalPaymentsAmount: revenueStats.total,
          totalPaymentsCount: revenueStats.count,
          pendingPayments,
        },
        latestRegistrations,
        upcomingEvents,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const getSiteSettings = async (_req, res, next) => {
  try {
    let settings = await SiteSetting.findOne({ key: "default" }).lean();
    if (!settings) {
      settings = await SiteSetting.create({ key: "default" });
    }

    return res.status(200).json({
      success: true,
      message: "Site settings retrieved",
      data: { settings },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const updateSiteSettings = async (req, res, next) => {
  try {
    const settings = await SiteSetting.findOneAndUpdate(
      { key: "default" },
      { $set: req.body },
      { new: true, upsert: true, runValidators: true }
    );

    await AuditLog.create({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: "SITE_SETTINGS_UPDATED",
      targetCollection: "site_settings",
      targetId: settings._id.toString(),
      changesSummary: { updatedKeys: Object.keys(req.body || {}) },
      ipAddress: req.ip || "",
    });

    return res.status(200).json({
      success: true,
      message: "Site settings updated",
      data: { settings },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const getAuditLogs = async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));

    const [logs, total] = await Promise.all([
      AuditLog.find()
        .populate("actorId", "fullName email role")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      AuditLog.countDocuments(),
    ]);

    return res.status(200).json({
      success: true,
      message: "Audit logs retrieved",
      data: { logs, total, page, totalPages: Math.ceil(total / limit) || 1 },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const updateUserDetails = async (req, res, next) => {
  try {
    const rawFullName = String(req.body?.fullName || "").trim();
    const rawEmail = String(req.body?.email || "").trim();
    const rawMobile = String(req.body?.mobile || "").trim();

    if (!rawFullName || !rawEmail || !rawMobile) {
      return res.status(400).json({
        success: false,
        message: "Full name, email, and mobile are required.",
        data: null,
        error: "VALIDATION_ERROR",
      });
    }

    const email = normalizeEmail(rawEmail);
    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address.",
        data: null,
        error: ["email"],
      });
    }

    const mobileNormalized = normalizeMobile(rawMobile);
    if (!isValidMobile(mobileNormalized)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid mobile number.",
        data: null,
        error: ["mobile"],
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

    const guardErr = checkAdminTargetGuard(target, req.user);
    if (guardErr) {
      return res.status(guardErr.status).json({
        success: false,
        message: guardErr.message,
        data: null,
        error: guardErr.error,
      });
    }

    const [dupEmail, dupMobile] = await Promise.all([
      User.findOne({ _id: { $ne: target._id }, email }).select("_id").lean(),
      User.findOne({
        _id: { $ne: target._id },
        $or: [{ mobileNormalized }, { mobile: mobileNormalized }, { mobile: rawMobile }],
      })
        .select("_id")
        .lean(),
    ]);

    if (dupEmail) {
      return res.status(409).json({
        success: false,
        message: "Email address is already registered to another user.",
        data: null,
        error: ["email"],
      });
    }

    if (dupMobile) {
      return res.status(409).json({
        success: false,
        message: "Mobile number is already registered to another user.",
        data: null,
        error: ["mobile"],
      });
    }

    const previousDetails = {
      fullName: target.fullName,
      email: target.email,
      mobile: target.mobile,
    };

    target.fullName = rawFullName;
    target.email = email;
    target.mobile = rawMobile;
    target.mobileNormalized = mobileNormalized;
    await target.save();

    await UserProfile.updateOne(
      { userId: target._id },
      { $set: { fullName: target.fullName } }
    );

    await AuditLog.create({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: "USER_DETAILS_UPDATED",
      targetCollection: "users",
      targetId: target._id.toString(),
      changesSummary: {
        previousDetails,
        nextDetails: {
          fullName: target.fullName,
          email: target.email,
          mobile: target.mobile,
        },
      },
      ipAddress: req.ip || "",
    });

    return res.status(200).json({
      success: true,
      message: "User details updated successfully.",
      data: { user: target },
      error: null,
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Email or mobile number is already registered.",
        data: null,
        error: "DUPLICATE_USER",
      });
    }
    next(err);
  }
};

export {
  getAdminOverview,
  getSiteSettings,
  updateSiteSettings,
  getAuditLogs,
  getAllUsers,
  getRegistrationApplications,
  getRegistrationApplicationById,
  getUserById,
  approveRegistration,
  rejectRegistration,
  updateUserStatus,
  updateUserRole,
  updateUserDetails,
  adminGetAllProfiles,
  adminUpdateDirectoryStatus,
};
