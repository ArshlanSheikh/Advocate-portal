import User from "./user.model.js";
import MemberProfile from "../members/member.model.js";
import { Membership } from "../memberships/membership.model.js";
import { RefreshToken } from "../auth/auth.model.js";
import { AuditLog } from "../admin/admin.model.js";

const getAllUsers = async (req, res, next) => {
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

const updateUserStatus = async (req, res, next) => {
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

    if (target.role === "super_admin" && req.user.role !== "super_admin") {
      return res.status(403).json({
        success: false,
        message: "Cannot modify a Super Admin account",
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

const updateUserRole = async (req, res, next) => {
  try {
    const { role, customPermissions } = req.body || {};
    const allowedRoles = ["member", "committee_staff", "admin", "super_admin"];
    if (!allowedRoles.includes(role)) {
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

    // Prevent demoting the last remaining super_admin
    if (target.role === "super_admin" && role !== "super_admin") {
      const superAdminCount = await User.countDocuments({
        role: "super_admin",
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
    if (Array.isArray(customPermissions)) {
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

// export { getAllUsers, getUserById, updateUserStatus, updateUserRole };



const updateUserDetails = async (req, res, next) => {
  try {
    const { fullName, email, mobile } = req.body || {};

    if (
      typeof fullName !== "string" ||
      typeof email !== "string" ||
      typeof mobile !== "string" ||
      !fullName.trim() ||
      !email.trim() ||
      !mobile.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Full name, email and mobile are required.",
        data: null,
        error: "VALIDATION_ERROR",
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

    if (target.role === "super_admin" && req.user.role !== "super_admin") {
      return res.status(403).json({
        success: false,
        message: "Cannot modify a Super Admin account.",
        data: null,
        error: "FORBIDDEN",
      });
    }

    const previousDetails = {
      fullName: target.fullName,
      email: target.email,
      mobile: target.mobile,
    };

    target.fullName = fullName.trim();
    target.email = email.trim().toLowerCase();
    target.mobile = mobile.trim();

    await target.save();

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
        message: "Email address is already registered.",
        data: null,
        error: "DUPLICATE_EMAIL",
      });
    }

    next(err);
  }
};

export {
  getAllUsers,
  getUserById,
  updateUserStatus,
  updateUserRole,
  updateUserDetails,
};
