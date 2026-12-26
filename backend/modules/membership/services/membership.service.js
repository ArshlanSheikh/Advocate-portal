import Membership from "../models/membership.model.js";
import UserMembership from "../models/userMembership.model.js";
import { USER_PORTAL_ROLES } from "../../users/user.model.js";
import { AuditLog } from "../../users/admin/admin.model.js";
import {
  assertPositiveIntegerPaise,
  buildMembershipError,
  buildPagination,
  computePlanStatus,
  generateCalendarMonthRange,
  isValidObjectId,
  parseUtcDate,
} from "../utils/membership.helper.js";
import { enrollEligibleUsersForPlan } from "./enrollment.service.js";
import { syncAllOverdueStatuses } from "./installment.service.js";

const resolveAndValidatePlanInputs = ({
  name,
  description,
  applicableRoles,
  startDate,
  endDate,
  monthlyFee,
  paymentDeadline,
  status,
  existing = null,
}) => {
  const resolvedName = name !== undefined ? String(name).trim() : existing?.name;
  if (!resolvedName || resolvedName.length < 2) {
    throw buildMembershipError(400, "Membership name must be at least 2 characters", ["name"]);
  }

  const resolvedDescription =
    description !== undefined ? String(description).trim() : existing?.description || "";

  let resolvedRoles = existing?.applicableRoles || [];
  if (applicableRoles !== undefined) {
    resolvedRoles = Array.isArray(applicableRoles)
      ? Array.from(
          new Set(
            applicableRoles
              .map((r) => String(r).trim().toUpperCase())
              .filter((r) => USER_PORTAL_ROLES.includes(r))
          )
        )
      : [];
    if (resolvedRoles.length === 0) {
      throw buildMembershipError(400, "At least one valid applicable user role is required", [
        "applicableRoles",
      ]);
    }
  }

  const resolvedStart =
    startDate !== undefined ? parseUtcDate(startDate, false) : existing?.startDate;
  const resolvedEnd = endDate !== undefined ? parseUtcDate(endDate, true) : existing?.endDate;

  if (!resolvedStart || !resolvedEnd) {
    throw buildMembershipError(400, "Valid startDate and endDate are required", [
      "startDate",
      "endDate",
    ]);
  }
  if (resolvedEnd < resolvedStart) {
    throw buildMembershipError(400, "endDate must be on or after startDate", ["endDate"]);
  }

  const resolvedMonthlyFee =
    monthlyFee !== undefined
      ? assertPositiveIntegerPaise(monthlyFee, "monthlyFee")
      : existing?.monthlyFee;

  // Never trust client totalMonths or totalAmount; always compute on backend
  const months = generateCalendarMonthRange(resolvedStart, resolvedEnd);
  const totalMonths = months.length;
  const totalAmount = resolvedMonthlyFee * totalMonths;

  let resolvedDeadline = existing?.paymentDeadline || resolvedEnd;
  if (paymentDeadline !== undefined) {
    resolvedDeadline = paymentDeadline ? parseUtcDate(paymentDeadline, true) : resolvedEnd;
  } else if (endDate !== undefined && !existing) {
    resolvedDeadline = resolvedEnd;
  }

  if (!resolvedDeadline || resolvedDeadline < resolvedStart) {
    throw buildMembershipError(
      400,
      "paymentDeadline must be a valid date on or after startDate",
      ["paymentDeadline"]
    );
  }

  const manualInactive =
    status !== undefined
      ? String(status).trim().toUpperCase() === "INACTIVE"
      : existing?.status === "INACTIVE";

  const resolvedStatus = computePlanStatus({
    startDate: resolvedStart,
    endDate: resolvedEnd,
    manualInactive,
  });

  return {
    name: resolvedName,
    description: resolvedDescription,
    applicableRoles: resolvedRoles,
    startDate: resolvedStart,
    endDate: resolvedEnd,
    monthlyFee: resolvedMonthlyFee,
    totalMonths,
    totalAmount,
    paymentDeadline: resolvedDeadline,
    status: resolvedStatus,
  };
};

export const createMembershipPlan = async ({ payload, adminId, actorRole, ipAddress = "" }) => {
  const computed = resolveAndValidatePlanInputs(payload || {});

  const plan = await Membership.create({
    ...computed,
    createdBy: adminId,
    updatedBy: adminId,
  });

  const enrollmentSummary = await enrollEligibleUsersForPlan(plan);

  await AuditLog.create({
    actorId: adminId,
    actorRole,
    action: "MEMBERSHIP_PLAN_CREATED",
    targetCollection: "memberships",
    targetId: plan._id.toString(),
    changesSummary: {
      name: plan.name,
      applicableRoles: plan.applicableRoles,
      monthlyFee: plan.monthlyFee,
      totalMonths: plan.totalMonths,
      totalAmount: plan.totalAmount,
      status: plan.status,
      enrolledCount: enrollmentSummary.enrolledCount,
    },
    ipAddress,
  });

  return { plan, enrollmentSummary };
};

export const updateMembershipPlan = async ({
  membershipId,
  payload,
  adminId,
  actorRole,
  ipAddress = "",
}) => {
  if (!isValidObjectId(membershipId)) {
    throw buildMembershipError(400, "Invalid membership plan ID", ["id"]);
  }

  const existing = await Membership.findById(membershipId);
  if (!existing) {
    throw buildMembershipError(404, "Membership plan not found", "NOT_FOUND");
  }

  const enrolledCount = await UserMembership.countDocuments({ membershipId: existing._id });

  // Prevent silently shrinking/breaking active enrolled calendars while preserving existing snapshots
  if (
    enrolledCount > 0 &&
    (payload?.startDate !== undefined || payload?.endDate !== undefined)
  ) {
    const newStart = payload.startDate !== undefined ? parseUtcDate(payload.startDate, false) : existing.startDate;
    const newEnd = payload.endDate !== undefined ? parseUtcDate(payload.endDate, true) : existing.endDate;
    if (!newStart || !newEnd || newStart.getTime() > existing.startDate.getTime() || newEnd.getTime() < existing.endDate.getTime()) {
      throw buildMembershipError(
        400,
        "Cannot shorten startDate or endDate after users have already been enrolled. Deactivate this plan and create a new configuration instead.",
        "ENROLLED_DATES_LOCKED"
      );
    }
  }

  const previous = {
    name: existing.name,
    monthlyFee: existing.monthlyFee,
    applicableRoles: existing.applicableRoles,
    paymentDeadline: existing.paymentDeadline,
    status: existing.status,
  };

  const computed = resolveAndValidatePlanInputs({ ...(payload || {}), existing });
  Object.assign(existing, computed, { updatedBy: adminId });
  await existing.save();

  // Existing UserMembership snapshots remain intact; new/newly-added eligible roles enroll automatically
  const enrollmentSummary = await enrollEligibleUsersForPlan(existing);

  await AuditLog.create({
    actorId: adminId,
    actorRole,
    action: "MEMBERSHIP_PLAN_UPDATED",
    targetCollection: "memberships",
    targetId: existing._id.toString(),
    changesSummary: {
      previous,
      updated: {
        name: existing.name,
        monthlyFee: existing.monthlyFee,
        applicableRoles: existing.applicableRoles,
        totalMonths: existing.totalMonths,
        totalAmount: existing.totalAmount,
        paymentDeadline: existing.paymentDeadline,
        status: existing.status,
      },
      newlyEnrolled: enrollmentSummary.enrolledCount,
    },
    ipAddress,
  });

  return { plan: existing, enrollmentSummary };
};

export const setMembershipPlanStatus = async ({
  membershipId,
  active,
  adminId,
  actorRole,
  ipAddress = "",
}) => {
  if (!isValidObjectId(membershipId)) {
    throw buildMembershipError(400, "Invalid membership plan ID", ["id"]);
  }

  const plan = await Membership.findById(membershipId);
  if (!plan) {
    throw buildMembershipError(404, "Membership plan not found", "NOT_FOUND");
  }

  const previousStatus = plan.status;
  plan.status = computePlanStatus({
    startDate: plan.startDate,
    endDate: plan.endDate,
    manualInactive: !Boolean(active),
  });
  plan.updatedBy = adminId;
  await plan.save();

  const enrollmentSummary =
    active && ["ACTIVE", "UPCOMING"].includes(plan.status)
      ? await enrollEligibleUsersForPlan(plan)
      : { enrolledCount: 0, skippedCount: 0 };

  await AuditLog.create({
    actorId: adminId,
    actorRole,
    action: active ? "MEMBERSHIP_PLAN_ACTIVATED" : "MEMBERSHIP_PLAN_DEACTIVATED",
    targetCollection: "memberships",
    targetId: plan._id.toString(),
    changesSummary: {
      previousStatus,
      nextStatus: plan.status,
      newlyEnrolled: enrollmentSummary.enrolledCount,
    },
    ipAddress,
  });

  return { plan, enrollmentSummary };
};

export const listMembershipPlans = async (query = {}) => {
  await syncAllOverdueStatuses();
  const { page, limit, skip } = buildPagination(query, 20, 50);
  const status = String(query.status || "ALL").trim().toUpperCase();
  const role = String(query.role || "ALL").trim().toUpperCase();
  const search = String(query.search || "").trim();

  const filter = {};
  if (status !== "ALL") filter.status = status;
  if (role !== "ALL" && USER_PORTAL_ROLES.includes(role)) filter.applicableRoles = role;
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: "i" } },
      { description: { $regex: search, $options: "i" } },
    ];
  }

  const [plans, total] = await Promise.all([
    Membership.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Membership.countDocuments(filter),
  ]);

  const planIds = plans.map((p) => p._id);
  const enrollmentStats =
    planIds.length > 0
      ? await UserMembership.aggregate([
          { $match: { membershipId: { $in: planIds } } },
          {
            $group: {
              _id: "$membershipId",
              enrolledCount: { $sum: 1 },
              collectedAmount: { $sum: "$totalPaid" },
              outstandingAmount: { $sum: "$remainingAmount" },
            },
          },
        ])
      : [];

  const statsMap = new Map(enrollmentStats.map((s) => [s._id.toString(), s]));
  const enriched = plans.map((p) => {
    const st = statsMap.get(p._id.toString()) || {
      enrolledCount: 0,
      collectedAmount: 0,
      outstandingAmount: 0,
    };
    return { ...p, ...st };
  });

  return {
    plans: enriched,
    total,
    page,
    totalPages: Math.ceil(total / limit) || 1,
  };
};

export const getMembershipPlanById = async (membershipId) => {
  if (!isValidObjectId(membershipId)) {
    throw buildMembershipError(400, "Invalid membership plan ID", ["id"]);
  }

  const plan = await Membership.findById(membershipId)
    .populate("createdBy", "fullName role")
    .populate("updatedBy", "fullName role")
    .lean();

  if (!plan) {
    throw buildMembershipError(404, "Membership plan not found", "NOT_FOUND");
  }

  const [stats] = await UserMembership.aggregate([
    { $match: { membershipId: plan._id } },
    {
      $group: {
        _id: "$membershipId",
        enrolledCount: { $sum: 1 },
        completedCount: { $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] } },
        overdueCount: { $sum: { $cond: [{ $eq: ["$status", "OVERDUE"] }, 1, 0] } },
        blockedCount: { $sum: { $cond: ["$isBlocked", 1, 0] } },
        collectedAmount: { $sum: "$totalPaid" },
        outstandingAmount: { $sum: "$remainingAmount" },
      },
    },
  ]);

  return {
    plan,
    stats: stats || {
      enrolledCount: 0,
      completedCount: 0,
      overdueCount: 0,
      blockedCount: 0,
      collectedAmount: 0,
      outstandingAmount: 0,
    },
  };
};
