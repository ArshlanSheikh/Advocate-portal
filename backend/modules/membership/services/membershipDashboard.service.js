import Membership from "../models/membership.model.js";
import UserMembership from "../models/userMembership.model.js";
import MembershipInstallment from "../models/membershipInstallment.model.js";
import User, { USER_PORTAL_ROLES } from "../../users/user.model.js";
import UserProfile from "../../users/userProfile.model.js";
import { AuditLog } from "../../users/admin/admin.model.js";
import { paymentService } from "../../payment/index.js";
import { buildMembershipError, buildPagination, isValidObjectId } from "../utils/membership.helper.js";
import {
  getInstallmentsForUserMembership,
  syncAllOverdueStatuses,
  syncUserMembershipSummary,
} from "./installment.service.js";
import { evaluateEligibilityForUser } from "./enrollment.service.js";

export const getAdminDashboardStats = async () => {
  await syncAllOverdueStatuses();

  const [totalPlans, umStats, uniqueEnrolledUsers] = await Promise.all([
    Membership.countDocuments(),
    UserMembership.aggregate([
      {
        $group: {
          _id: null,
          totalEnrollments: { $sum: 1 },
          activeCount: { $sum: { $cond: [{ $eq: ["$status", "ACTIVE"] }, 1, 0] } },
          overdueCount: { $sum: { $cond: [{ $eq: ["$status", "OVERDUE"] }, 1, 0] } },
          completedCount: { $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] } },
          expiredCount: { $sum: { $cond: [{ $eq: ["$status", "EXPIRED"] }, 1, 0] } },
          blockedCount: { $sum: { $cond: ["$isBlocked", 1, 0] } },
          totalExpectedAmount: { $sum: "$membershipSnapshot.totalAmount" },
          totalCollectedAmount: { $sum: "$totalPaid" },
          totalOutstandingAmount: { $sum: "$remainingAmount" },
        },
      },
    ]),
    UserMembership.distinct("userId"),
  ]);

  const agg = umStats[0] || {
    totalEnrollments: 0,
    activeCount: 0,
    overdueCount: 0,
    completedCount: 0,
    expiredCount: 0,
    blockedCount: 0,
    totalExpectedAmount: 0,
    totalCollectedAmount: 0,
    totalOutstandingAmount: 0,
  };

  return {
    totalMembershipPlans: totalPlans,
    totalEnrolledUsers: uniqueEnrolledUsers.length,
    totalEnrollments: agg.totalEnrollments,
    activeMemberships: agg.activeCount,
    overdueMemberships: agg.overdueCount,
    completedMemberships: agg.completedCount,
    expiredMemberships: agg.expiredCount,
    blockedMemberships: agg.blockedCount,
    totalExpectedAmount: agg.totalExpectedAmount,
    totalCollectedAmount: agg.totalCollectedAmount,
    totalOutstandingAmount: agg.totalOutstandingAmount,
  };
};

export const listEnrolledUserMemberships = async (query = {}) => {
  await syncAllOverdueStatuses();
  const { page, limit, skip } = buildPagination(query, 15, 50);

  const status = String(query.status || "ALL").trim().toUpperCase();
  const role = String(query.role || "ALL").trim().toUpperCase();
  const membershipId = String(query.membershipId || "ALL").trim();
  const search = String(query.search || "").trim();

  const filter = {};
  if (status !== "ALL") filter.status = status;
  if (membershipId !== "ALL" && isValidObjectId(membershipId)) {
    filter.membershipId = membershipId;
  }

  if (search || (role !== "ALL" && USER_PORTAL_ROLES.includes(role))) {
    const userFilter = {};
    if (role !== "ALL" && USER_PORTAL_ROLES.includes(role)) userFilter.role = role;
    if (search) {
      userFilter.$or = [
        { fullName: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
        { mobile: { $regex: search, $options: "i" } },
      ];
    }
    const matchedUserIds = await User.find(userFilter).distinct("_id");
    if (search && (role === "ALL" || !USER_PORTAL_ROLES.includes(role))) {
      filter.$or = [
        { userId: { $in: matchedUserIds } },
        { "membershipSnapshot.name": { $regex: search, $options: "i" } },
      ];
    } else {
      filter.userId = { $in: matchedUserIds };
    }
  }

  const [enrollments, total] = await Promise.all([
    UserMembership.find(filter)
      .populate("userId", "fullName email mobile role accountStatus")
      .populate("membershipId", "name status")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    UserMembership.countDocuments(filter),
  ]);

  return {
    enrollments,
    total,
    page,
    totalPages: Math.ceil(total / limit) || 1,
  };
};

export const getAdminUserMembershipDetail = async (userMembershipId) => {
  if (!isValidObjectId(userMembershipId)) {
    throw buildMembershipError(400, "Invalid user membership ID", ["id"]);
  }

  const synced = await syncUserMembershipSummary({ userMembershipId });
  if (!synced) {
    throw buildMembershipError(404, "UserMembership record not found", "NOT_FOUND");
  }

  const userMembership = await UserMembership.findById(userMembershipId)
    .populate("userId", "fullName email mobile role accountStatus")
    .populate("membershipId", "name description status startDate endDate paymentDeadline")
    .populate("blockedBy", "fullName role")
    .lean();

  const [profile, installments, paymentsData, refundsData, auditLogs] = await Promise.all([
    UserProfile.findOne({ userId: userMembership.userId?._id }).lean(),
    MembershipInstallment.find({ userMembershipId }).sort({ year: 1, month: 1 }).lean(),
    paymentService.getPaymentsByService({
      serviceType: "MEMBERSHIP",
      serviceReferenceId: userMembershipId.toString(),
      limit: 50,
    }),
    paymentService.getRefundHistory({
      userId: userMembership.userId?._id,
      serviceType: "MEMBERSHIP",
      limit: 50,
    }),
    AuditLog.find({ targetId: userMembershipId.toString() })
      .populate("actorId", "fullName role")
      .sort({ createdAt: -1 })
      .limit(25)
      .lean(),
  ]);

  const overdueMonthsCount = installments.filter((i) => i.status === "OVERDUE").length;

  return {
    userMembership,
    profile: profile || null,
    installments,
    overdueMonthsCount,
    payments: paymentsData.payments || [],
    refunds: (refundsData.refunds || []).filter(
      (r) => r.serviceReferenceId === userMembershipId.toString()
    ),
    auditLogs,
  };
};

export const getMyMemberships = async (userId) => {
  await evaluateEligibilityForUser(userId);
  await syncAllOverdueStatuses({ userId });

  const memberships = await UserMembership.find({ userId })
    .populate("membershipId", "name description status")
    .sort({ createdAt: -1 })
    .lean();

  const umIds = memberships.map((m) => m._id);
  const allInstallments =
    umIds.length > 0
      ? await MembershipInstallment.find({ userMembershipId: { $in: umIds } })
          .sort({ year: 1, month: 1 })
          .lean()
      : [];

  const instMap = new Map();
  for (const inst of allInstallments) {
    const key = inst.userMembershipId.toString();
    if (!instMap.has(key)) instMap.set(key, []);
    instMap.get(key).push(inst);
  }

  return memberships.map((m) => {
    const insts = instMap.get(m._id.toString()) || [];
    const overdueCount = insts.filter((i) => i.status === "OVERDUE").length;
    return {
      ...m,
      overdueMonths: overdueCount,
      installments: insts,
    };
  });
};

export const getMyMembershipDetail = async ({ userMembershipId, userId }) => {
  if (!isValidObjectId(userMembershipId)) {
    throw buildMembershipError(400, "Invalid membership ID", ["id"]);
  }

  const um = await UserMembership.findById(userMembershipId)
    .populate("membershipId", "name description status")
    .lean();

  if (!um) {
    throw buildMembershipError(404, "Membership enrollment not found", "NOT_FOUND");
  }
  if (um.userId.toString() !== String(userId)) {
    throw buildMembershipError(403, "You are not authorized to view this membership", "FORBIDDEN");
  }

  const [installments, paymentsData] = await Promise.all([
    getInstallmentsForUserMembership({ userMembershipId: um._id }),
    paymentService.getPaymentsByService({
      serviceType: "MEMBERSHIP",
      serviceReferenceId: um._id.toString(),
      limit: 50,
    }),
  ]);

  const refreshed = await UserMembership.findById(um._id)
    .populate("membershipId", "name description status")
    .lean();

  return {
    userMembership: refreshed,
    installments,
    overdueMonths: installments.filter((i) => i.status === "OVERDUE").length,
    payments: paymentsData.payments || [],
  };
};

export const blockUserMembership = async ({
  userMembershipId,
  reason,
  adminId,
  actorRole,
  ipAddress = "",
}) => {
  if (!isValidObjectId(userMembershipId)) {
    throw buildMembershipError(400, "Invalid user membership ID", ["id"]);
  }

  const um = await UserMembership.findById(userMembershipId);
  if (!um) {
    throw buildMembershipError(404, "UserMembership record not found", "NOT_FOUND");
  }
  if (um.isBlocked) {
    throw buildMembershipError(400, "Membership is already blocked", "ALREADY_BLOCKED");
  }

  um.isBlocked = true;
  um.status = "BLOCKED";
  um.blockedAt = new Date();
  um.blockedBy = adminId;
  um.blockReason = String(reason || "Blocked by administration").trim();
  await um.save();

  await AuditLog.create({
    actorId: adminId,
    actorRole,
    action: "MEMBERSHIP_BLOCKED",
    targetCollection: "user_memberships",
    targetId: um._id.toString(),
    changesSummary: { blockReason: um.blockReason },
    ipAddress,
  });

  return um;
};

export const unblockUserMembership = async ({
  userMembershipId,
  adminId,
  actorRole,
  ipAddress = "",
}) => {
  if (!isValidObjectId(userMembershipId)) {
    throw buildMembershipError(400, "Invalid user membership ID", ["id"]);
  }

  const um = await UserMembership.findById(userMembershipId);
  if (!um) {
    throw buildMembershipError(404, "UserMembership record not found", "NOT_FOUND");
  }
  if (!um.isBlocked) {
    throw buildMembershipError(400, "Membership is not blocked", "NOT_BLOCKED");
  }

  um.isBlocked = false;
  um.blockedAt = null;
  um.blockedBy = null;
  um.blockReason = "";
  await um.save();

  const updated = await syncUserMembershipSummary({ userMembershipId: um._id });

  await AuditLog.create({
    actorId: adminId,
    actorRole,
    action: "MEMBERSHIP_UNBLOCKED",
    targetCollection: "user_memberships",
    targetId: um._id.toString(),
    changesSummary: { restoredStatus: updated?.status },
    ipAddress,
  });

  return updated;
};
