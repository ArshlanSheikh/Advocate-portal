import MembershipInstallment from "../models/membershipInstallment.model.js";
import UserMembership from "../models/userMembership.model.js";
import Membership from "../models/membership.model.js";
import {
  assertPositiveIntegerMonths,
  buildMembershipError,
  computePlanStatus,
  extractCalendarYearMonth,
  generateCalendarMonthRange,
  isCalendarMonthBefore,
  runInOptionalTransaction,
} from "../utils/membership.helper.js";

/**
 * Generates idempotent monthly installment records for a UserMembership across the
 * full membership calendar range (inclusive of start month and end month).
 * Supports late enrollment: installs all months from membership start month to end month.
 */
export const generateInstallmentsForEnrollment = async ({
  userMembership,
  session = null,
  referenceDate = new Date(),
}) => {
  const { startDate, endDate, monthlyFee } = userMembership.membershipSnapshot;
  const calendarMonths = generateCalendarMonthRange(startDate, endDate);

  const existing = await MembershipInstallment.find({
    userMembershipId: userMembership._id,
  })
    .select("year month")
    .session(session || null)
    .lean();

  const existingKeys = new Set(existing.map((e) => `${e.year}-${e.month}`));

  const toInsert = [];
  for (const { year, month } of calendarMonths) {
    const key = `${year}-${month}`;
    if (existingKeys.has(key)) continue;

    const initialStatus = isCalendarMonthBefore(year, month, referenceDate)
      ? "OVERDUE"
      : "UNPAID";

    toInsert.push({
      userMembershipId: userMembership._id,
      membershipId: userMembership.membershipId,
      userId: userMembership.userId,
      month,
      year,
      amount: monthlyFee,
      status: initialStatus,
      paymentId: null,
      paidAt: null,
    });
  }

  if (toInsert.length > 0) {
    try {
      await MembershipInstallment.insertMany(toInsert, {
        ordered: false,
        ...(session ? { session } : {}),
      });
    } catch (err) {
      // Ignore duplicate-key races if concurrent enrollment hit the unique index
      if (err?.code !== 11000 && !err?.writeErrors?.every((e) => e.code === 11000)) {
        throw err;
      }
    }
  }

  return syncUserMembershipSummary({ userMembershipId: userMembership._id, session, referenceDate });
};

/**
 * Recomputes installment overdue transitions and UserMembership totals/status from
 * authoritative database installment records so dashboard queries never rely solely
 * on background scheduler timing.
 */
export const syncUserMembershipSummary = async ({
  userMembershipId,
  session = null,
  referenceDate = new Date(),
}) => {
  const um = await UserMembership.findById(userMembershipId).session(session || null);
  if (!um) return null;

  const cur = extractCalendarYearMonth(referenceDate);

  // Mark past calendar months that remain UNPAID as OVERDUE
  await MembershipInstallment.updateMany(
    {
      userMembershipId: um._id,
      status: "UNPAID",
      $or: [
        { year: { $lt: cur.year } },
        { year: cur.year, month: { $lt: cur.month } },
      ],
    },
    { $set: { status: "OVERDUE" } },
    session ? { session } : undefined
  );

  // Reconcile any future/current month marked OVERDUE back to UNPAID if date moved earlier (e.g., tests)
  await MembershipInstallment.updateMany(
    {
      userMembershipId: um._id,
      status: "OVERDUE",
      $or: [
        { year: { $gt: cur.year } },
        { year: cur.year, month: { $gte: cur.month } },
      ],
    },
    { $set: { status: "UNPAID" } },
    session ? { session } : undefined
  );

  const installments = await MembershipInstallment.find({ userMembershipId: um._id })
    .sort({ year: 1, month: 1 })
    .session(session || null)
    .lean();

  let paidCount = 0;
  let totalPaid = 0;
  let overdueCount = 0;

  for (const inst of installments) {
    if (inst.status === "PAID") {
      paidCount += 1;
      totalPaid += inst.amount;
    } else if (inst.status === "OVERDUE") {
      overdueCount += 1;
    }
  }

  const totalMonths = installments.length || um.totalMonths;
  const unpaidMonths = Math.max(0, totalMonths - paidCount);
  const remainingAmount = Math.max(0, um.membershipSnapshot.totalAmount - totalPaid);

  let nextStatus = "ACTIVE";
  if (um.isBlocked) {
    nextStatus = "BLOCKED";
  } else if (unpaidMonths === 0 && remainingAmount === 0) {
    nextStatus = "COMPLETED";
  } else if (referenceDate > new Date(um.membershipSnapshot.endDate)) {
    nextStatus = "EXPIRED";
  } else if (
    overdueCount > 0 ||
    referenceDate > new Date(um.membershipSnapshot.paymentDeadline)
  ) {
    nextStatus = "OVERDUE";
  }

  um.totalMonths = totalMonths;
  um.paidMonths = paidCount;
  um.unpaidMonths = unpaidMonths;
  um.totalPaid = totalPaid;
  um.remainingAmount = remainingAmount;
  um.status = nextStatus;

  await um.save({ session: session || undefined });
  return um;
};

/**
 * Bulk-syncs all active/overdue/upcoming plans & non-completed UserMemberships cleanly
 * without loading N+1 installment arrays unnecessarily.
 */
export const syncAllOverdueStatuses = async ({ userId = null, referenceDate = new Date() } = {}) => {
  const cur = extractCalendarYearMonth(referenceDate);

  // 1. Sync plan statuses (preserve INACTIVE manually deactivated plans)
  const plans = await Membership.find({ status: { $ne: "INACTIVE" } });
  for (const plan of plans) {
    const computed = computePlanStatus(
      { startDate: plan.startDate, endDate: plan.endDate, manualInactive: false },
      referenceDate
    );
    if (plan.status !== computed) {
      plan.status = computed;
      await plan.save();
    }
  }

  // 2. Bulk-update past unpaid installments to OVERDUE
  const instFilter = {
    status: "UNPAID",
    $or: [
      { year: { $lt: cur.year } },
      { year: cur.year, month: { $lt: cur.month } },
    ],
  };
  if (userId) instFilter.userId = userId;
  await MembershipInstallment.updateMany(instFilter, { $set: { status: "OVERDUE" } });

  // 3. Update affected UserMembership statuses
  const umFilter = { status: { $nin: ["COMPLETED", "BLOCKED"] } };
  if (userId) umFilter.userId = userId;
  const openEnrollments = await UserMembership.find(umFilter).select("_id").lean();

  for (const row of openEnrollments) {
    await syncUserMembershipSummary({ userMembershipId: row._id, referenceDate });
  }
};

export const getInstallmentsForUserMembership = async ({
  userMembershipId,
  referenceDate = new Date(),
}) => {
  await syncUserMembershipSummary({ userMembershipId, referenceDate });
  return MembershipInstallment.find({ userMembershipId })
    .sort({ year: 1, month: 1 })
    .lean();
};

/**
 * Atomically allocates a verified/recorded central Payment to the earliest unpaid
 * (UNPAID or OVERDUE) monthly installments for that UserMembership.
 * Idempotent by paymentId: repeated calls for the same paymentId are safe no-ops.
 */
export const allocatePaymentToInstallments = async (payment) => {
  if (!payment?._id || !payment?.serviceReferenceId) {
    throw buildMembershipError(400, "Payment missing serviceReferenceId (UserMembership ID)", [
      "serviceReferenceId",
    ]);
  }

  return runInOptionalTransaction(async (session) => {
    // Strict idempotency guard: never allocate the same paymentId twice
    const existingAllocated = await MembershipInstallment.find({ paymentId: payment._id })
      .sort({ year: 1, month: 1 })
      .session(session || null)
      .lean();

    if (existingAllocated.length > 0) {
      const um = await UserMembership.findById(payment.serviceReferenceId).session(session || null);
      return {
        alreadyAllocated: true,
        allocatedInstallments: existingAllocated,
        userMembership: um,
      };
    }

    const um = await UserMembership.findById(payment.serviceReferenceId).session(session || null);
    if (!um) {
      throw buildMembershipError(404, "UserMembership record not found for allocation", "NOT_FOUND");
    }

    const monthlyFee = um.membershipSnapshot.monthlyFee;
    const requestedMonths = Number(payment.metadata?.monthsCount);
    const monthsCount = Number.isInteger(requestedMonths)
      ? requestedMonths
      : Math.floor(payment.amount / monthlyFee);

    assertPositiveIntegerMonths(monthsCount, "monthsCount");

    if (payment.amount !== monthsCount * monthlyFee) {
      throw buildMembershipError(
        409,
        `Payment amount (${payment.amount}) does not equal ${monthsCount} × ${monthlyFee}`,
        "AMOUNT_MISMATCH"
      );
    }

    const unpaidSlots = await MembershipInstallment.find({
      userMembershipId: um._id,
      status: { $in: ["UNPAID", "OVERDUE"] },
    })
      .sort({ year: 1, month: 1 })
      .limit(monthsCount)
      .session(session || null);

    if (unpaidSlots.length < monthsCount) {
      throw buildMembershipError(
        409,
        `Only ${unpaidSlots.length} unpaid installment(s) remain, cannot allocate ${monthsCount}`,
        "INSUFFICIENT_UNPAID_INSTALLMENTS"
      );
    }

    const targetIds = unpaidSlots.map((slot) => slot._id);
    const paidAt = payment.receivedAt || new Date();

    const updateRes = await MembershipInstallment.updateMany(
      {
        _id: { $in: targetIds },
        status: { $in: ["UNPAID", "OVERDUE"] },
        paymentId: null,
      },
      {
        $set: {
          status: "PAID",
          paymentId: payment._id,
          paidAt,
        },
      },
      session ? { session } : undefined
    );

    if (updateRes.modifiedCount !== targetIds.length) {
      throw buildMembershipError(
        409,
        "Concurrent installment allocation detected; retry safely",
        "ALLOCATION_CONFLICT"
      );
    }

    const updatedUm = await syncUserMembershipSummary({
      userMembershipId: um._id,
      session,
    });

    const allocatedInstallments = await MembershipInstallment.find({
      _id: { $in: targetIds },
    })
      .sort({ year: 1, month: 1 })
      .session(session || null)
      .lean();

    return {
      alreadyAllocated: false,
      allocatedInstallments,
      userMembership: updatedUm,
    };
  });
};

/**
 * Validates whether a refund amount can cleanly revert whole calendar-month installments
 * tied to the specified payment, then executes the installment revert atomically.
 */
export const validateRefundInstallmentReversal = async ({ userMembershipId, payment, refundAmount }) => {
  const um = await UserMembership.findById(userMembershipId).lean();
  if (!um) {
    throw buildMembershipError(404, "UserMembership record not found", "NOT_FOUND");
  }

  const monthlyFee = um.membershipSnapshot.monthlyFee;
  if (!Number.isInteger(refundAmount) || refundAmount <= 0 || refundAmount % monthlyFee !== 0) {
    throw buildMembershipError(
      400,
      `Refund amount must be a positive multiple of the monthly fee (${monthlyFee} paise) so whole calendar installments can be reverted cleanly`,
      ["refundAmount"]
    );
  }

  const monthsToRevert = refundAmount / monthlyFee;
  const allocatedPaid = await MembershipInstallment.find({
    userMembershipId: um._id,
    paymentId: payment._id,
    status: "PAID",
  })
    .sort({ year: -1, month: -1 })
    .lean();

  if (allocatedPaid.length < monthsToRevert) {
    throw buildMembershipError(
      409,
      `Cannot revert ${monthsToRevert} month(s): only ${allocatedPaid.length} paid installment(s) are linked to this payment`,
      "INSUFFICIENT_LINKED_INSTALLMENTS"
    );
  }

  return {
    userMembership: um,
    monthsToRevert,
    installmentsToRevert: allocatedPaid.slice(0, monthsToRevert),
  };
};

export const revertInstallmentsForRefund = async ({
  userMembershipId,
  paymentId,
  monthsToRevert,
  referenceDate = new Date(),
}) => {
  return runInOptionalTransaction(async (session) => {
    const slots = await MembershipInstallment.find({
      userMembershipId,
      paymentId,
      status: "PAID",
    })
      .sort({ year: -1, month: -1 })
      .limit(monthsToRevert)
      .session(session || null);

    if (slots.length < monthsToRevert) {
      throw buildMembershipError(
        409,
        "Linked paid installments changed concurrently during refund reversal",
        "REFUND_REVERT_CONFLICT"
      );
    }

    for (const slot of slots) {
      slot.status = isCalendarMonthBefore(slot.year, slot.month, referenceDate)
        ? "OVERDUE"
        : "UNPAID";
      slot.paymentId = null;
      slot.paidAt = null;
      await slot.save({ session: session || undefined });
    }

    const updatedUm = await syncUserMembershipSummary({
      userMembershipId,
      session,
      referenceDate,
    });

    return {
      revertedCount: slots.length,
      revertedInstallments: slots.map((s) => ({ month: s.month, year: s.year })),
      userMembership: updatedUm,
    };
  });
};
