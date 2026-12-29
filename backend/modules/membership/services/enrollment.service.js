import Membership from "../models/membership.model.js";
import UserMembership from "../models/userMembership.model.js";
import User, { USER_PORTAL_ROLES } from "../../users/user.model.js";
import Notification from "../../notifications/notification.model.js";
import {
  buildInitialInstallments,
  reconcileInstallmentsAndSummary,
  syncUserMembershipSummary,
} from "./installment.service.js";

const buildSnapshot = (plan, userRole) => ({
  name: plan.name,
  applicableRole: userRole,
  monthlyFee: plan.monthlyFee,
  startDate: plan.startDate,
  endDate: plan.endDate,
  paymentDeadline: plan.paymentDeadline,
  totalMonths: plan.totalMonths,
  totalAmount: plan.totalAmount,
});

const notifyEnrollment = async ({ userId, plan, userMembership }) => {
  try {
    const rupees = (plan.totalAmount / 100).toLocaleString("en-IN");
    await Notification.create({
      userId,
      title: "New Membership Enrolled",
      message: `You have been enrolled in "${plan.name}" (${plan.totalMonths} months, INR ${rupees} total). Visit My Membership to view installments.`,
      type: "system",
      relatedEntityType: "memberships",
      relatedEntityId: userMembership._id.toString(),
    });
  } catch {
    // Non-blocking alert: enrollment remains authoritative
  }
};

/**
 * Enrolls one eligible active portal user into a single membership plan idempotently.
 * Safe against concurrent calls via unique compound index { membershipId, userId }.
 */
export const enrollSingleUserInPlan = async ({ user, plan, referenceDate = new Date() }) => {
  if (!user || !plan) return { created: false, userMembership: null };
  if (user.accountStatus !== "active") return { created: false, userMembership: null };
  if (!USER_PORTAL_ROLES.includes(user.role)) return { created: false, userMembership: null };
  if (!plan.applicableRoles.includes(user.role)) return { created: false, userMembership: null };
  if (!["ACTIVE", "UPCOMING"].includes(plan.status)) return { created: false, userMembership: null };

  const existing = await UserMembership.findOne({
    membershipId: plan._id,
    userId: user._id,
  });

  if (existing) {
    await syncUserMembershipSummary({ userMembershipId: existing._id, referenceDate });
    return { created: false, userMembership: existing };
  }

  let createdUm = null;
  let wasCreated = false;

  try {
    const snapshot = buildSnapshot(plan, user.role);
    const initialInstallments = buildInitialInstallments(snapshot, referenceDate);
    const initialSummary = reconcileInstallmentsAndSummary(
      {
        membershipSnapshot: snapshot,
        installments: initialInstallments,
        isBlocked: false,
      },
      referenceDate
    );

    createdUm = await UserMembership.create({
      membershipId: plan._id,
      userId: user._id,
      membershipSnapshot: snapshot,
      installments: initialSummary.installments,
      totalPaid: initialSummary.totalPaid,
      remainingAmount: initialSummary.remainingAmount,
      paidMonths: initialSummary.paidMonths,
      unpaidMonths: initialSummary.unpaidMonths,
      totalMonths: initialSummary.totalMonths,
      status: initialSummary.status,
      enrolledAt: new Date(),
    });

    wasCreated = true;
  } catch (err) {
    if (err?.code === 11000) {
      createdUm = await UserMembership.findOne({
        membershipId: plan._id,
        userId: user._id,
      });
      if (createdUm) {
        await syncUserMembershipSummary({ userMembershipId: createdUm._id, referenceDate });
      }
      return { created: false, userMembership: createdUm };
    }
    throw err;
  }

  if (wasCreated && createdUm) {
    await notifyEnrollment({ userId: user._id, plan, userMembership: createdUm });
  }

  return { created: wasCreated, userMembership: createdUm };
};

/**
 * Finds all currently eligible active users for a Membership plan and enrolls
 * any who do not already have a UserMembership record for that plan.
 */
export const enrollEligibleUsersForPlan = async (plan, { referenceDate = new Date() } = {}) => {
  if (!plan || !["ACTIVE", "UPCOMING"].includes(plan.status)) {
    return { enrolledCount: 0, skippedCount: 0 };
  }

  const eligibleUsers = await User.find({
    role: { $in: plan.applicableRoles },
    accountStatus: "active",
    applicationStatus: { $nin: ["PENDING", "REJECTED"] },
  })
    .select("_id role accountStatus applicationStatus fullName")
    .lean();

  if (eligibleUsers.length === 0) {
    return { enrolledCount: 0, skippedCount: 0 };
  }

  const existingIds = new Set(
    (
      await UserMembership.find({
        membershipId: plan._id,
        userId: { $in: eligibleUsers.map((u) => u._id) },
      })
        .select("userId")
        .lean()
    ).map((m) => m.userId.toString())
  );

  let enrolledCount = 0;
  let skippedCount = 0;

  for (const user of eligibleUsers) {
    if (existingIds.has(user._id.toString())) {
      skippedCount += 1;
      continue;
    }
    const res = await enrollSingleUserInPlan({ user, plan, referenceDate });
    if (res.created) enrolledCount += 1;
    else skippedCount += 1;
  }

  return { enrolledCount, skippedCount };
};

/**
 * Enrolls a newly approved or role-updated active user into all open applicable
 * memberships without duplicating existing enrollments or deleting historical ones.
 */
export const evaluateEligibilityForUser = async (userId, { referenceDate = new Date() } = {}) => {
  if (!userId) return [];

  const user = await User.findById(userId)
    .select("_id role accountStatus applicationStatus fullName")
    .lean();

  if (!user || user.accountStatus !== "active" || !USER_PORTAL_ROLES.includes(user.role)) {
    return [];
  }
  if (user.applicationStatus === "PENDING" || user.applicationStatus === "REJECTED") {
    return [];
  }

  const openPlans = await Membership.find({
    status: { $in: ["ACTIVE", "UPCOMING"] },
    applicableRoles: user.role,
  }).lean();

  const enrolled = [];
  for (const plan of openPlans) {
    const res = await enrollSingleUserInPlan({ user, plan, referenceDate });
    if (res.created && res.userMembership) {
      enrolled.push(res.userMembership);
    }
  }

  return enrolled;
};
