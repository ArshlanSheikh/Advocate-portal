import UserMembership from "../models/userMembership.model.js";
import Membership from "../models/membership.model.js";
import {
  assertPositiveIntegerMonths,
  buildMembershipError,
  computePlanStatus,
  generateCalendarMonthRange,
  isCalendarMonthBefore,
} from "../utils/membership.helper.js";

/**
 * Generates pre-populated chronological monthly installment objects for a
 * UserMembership snapshot across startDate..endDate (inclusive).
 */
export const buildInitialInstallments = (snapshot, referenceDate = new Date()) => {
  const calendarMonths = generateCalendarMonthRange(snapshot.startDate, snapshot.endDate);
  return calendarMonths.map(({ year, month }) => ({
    month,
    year,
    amount: snapshot.monthlyFee,
    status: isCalendarMonthBefore(year, month, referenceDate) ? "OVERDUE" : "UNPAID",
    paymentId: null,
    paidAt: null,
  }));
};

/**
 * Reconciles embedded installment overdue transitions (UNPAID <-> OVERDUE) against
 * referenceDate and computes summary counters + UserMembership.status.
 */
export const reconcileInstallmentsAndSummary = (um, referenceDate = new Date()) => {
  const snap = um.membershipSnapshot;
  let dirty = false;

  const list = (um.installments || []).map((raw) => {
    const item = typeof raw.toObject === "function" ? raw.toObject() : { ...raw };
    if (item.status === "UNPAID" && isCalendarMonthBefore(item.year, item.month, referenceDate)) {
      item.status = "OVERDUE";
      dirty = true;
    } else if (
      item.status === "OVERDUE" &&
      !isCalendarMonthBefore(item.year, item.month, referenceDate)
    ) {
      item.status = "UNPAID";
      dirty = true;
    }
    return item;
  });

  list.sort((a, b) => a.year - b.year || a.month - b.month);

  let paidMonths = 0;
  let totalPaid = 0;
  let overdueCount = 0;

  for (const inst of list) {
    if (inst.status === "PAID") {
      paidMonths += 1;
      totalPaid += inst.amount;
    } else if (inst.status === "OVERDUE") {
      overdueCount += 1;
    }
  }

  const totalMonths = list.length || um.totalMonths;
  const unpaidMonths = Math.max(0, totalMonths - paidMonths);
  const remainingAmount = Math.max(0, Number(snap.totalAmount || 0) - totalPaid);

  let nextStatus = "ACTIVE";
  if (um.isBlocked) {
    nextStatus = "BLOCKED";
  } else if (unpaidMonths === 0 && remainingAmount === 0) {
    nextStatus = "COMPLETED";
  } else if (referenceDate > new Date(snap.endDate)) {
    nextStatus = "EXPIRED";
  } else if (overdueCount > 0 || referenceDate > new Date(snap.paymentDeadline)) {
    nextStatus = "OVERDUE";
  }

  if (
    um.totalMonths !== totalMonths ||
    um.paidMonths !== paidMonths ||
    um.unpaidMonths !== unpaidMonths ||
    um.totalPaid !== totalPaid ||
    um.remainingAmount !== remainingAmount ||
    um.status !== nextStatus
  ) {
    dirty = true;
  }

  return {
    installments: list,
    totalMonths,
    paidMonths,
    unpaidMonths,
    totalPaid,
    remainingAmount,
    overdueCount,
    status: nextStatus,
    dirty,
  };
};

/**
 * Syncs embedded installments and UserMembership counters/status in a single document
 * write whenever overdue calendar months or deadline state changed.
 */
export const syncUserMembershipSummary = async ({
  userMembershipId,
  referenceDate = new Date(),
}) => {
  const um = await UserMembership.findById(userMembershipId);
  if (!um) return null;

  if (!Array.isArray(um.installments) || um.installments.length === 0) {
    const legacyCollection = um.constructor?.db?.collection?.("membershipinstallments");
    const legacyRows = legacyCollection
      ? await legacyCollection
          .find({ userMembershipId: um._id })
          .sort({ year: 1, month: 1 })
          .toArray()
      : [];

    um.installments =
      legacyRows.length > 0
        ? legacyRows.map((row) => ({
            _id: row._id,
            month: row.month,
            year: row.year,
            amount: row.amount,
            status: row.status,
            paymentId: row.paymentId || null,
            paidAt: row.paidAt || null,
          }))
        : buildInitialInstallments(um.membershipSnapshot, referenceDate);
  }

  const reconciled = reconcileInstallmentsAndSummary(um, referenceDate);
  if (!reconciled.dirty) {
    return um;
  }

  um.installments = reconciled.installments;
  um.totalMonths = reconciled.totalMonths;
  um.paidMonths = reconciled.paidMonths;
  um.unpaidMonths = reconciled.unpaidMonths;
  um.totalPaid = reconciled.totalPaid;
  um.remainingAmount = reconciled.remainingAmount;
  um.status = reconciled.status;

  await um.save();
  return um;
};

/**
 * Periodic & query-time sync sweeping open plans and open UserMembership records
 * so embedded installment statuses and parent summaries remain fresh in MongoDB.
 */
export const syncAllOverdueStatuses = async ({ userId = null, referenceDate = new Date() } = {}) => {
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
  const um = await syncUserMembershipSummary({ userMembershipId, referenceDate });
  if (!um) {
    throw buildMembershipError(404, "UserMembership record not found", "NOT_FOUND");
  }
  const plain = um.toObject();
  return (plain.installments || []).sort((a, b) => a.year - b.year || a.month - b.month);
};

export const getNextUnpaidInstallmentSlots = (userMembership, count) => {
  return (userMembership?.installments || [])
    .filter((i) => (i.status === "UNPAID" || i.status === "OVERDUE") && !i.paymentId)
    .sort((a, b) => a.year - b.year || a.month - b.month)
    .slice(0, count)
    .map((i) => ({ month: i.month, year: i.year }));
};

export const hasUserOverdueMembership = async (userId, referenceDate = new Date()) => {
  if (!userId) return false;
  await syncAllOverdueStatuses({ userId, referenceDate });
  const exists = await UserMembership.exists({ userId, status: "OVERDUE" });
  return Boolean(exists);
};

/**
 * Atomically allocates a verified/recorded central Payment to the earliest unpaid
 * (UNPAID or OVERDUE) slots inside `UserMembership.installments` in a single document update.
 * Idempotent by paymentId: repeated calls for the same paymentId are safe no-ops.
 */
export const allocatePaymentToInstallments = async (payment, referenceDate = new Date()) => {
  if (!payment?._id || !payment?.serviceReferenceId) {
    throw buildMembershipError(400, "Payment missing serviceReferenceId (UserMembership ID)", [
      "serviceReferenceId",
    ]);
  }

  const um = await syncUserMembershipSummary({
    userMembershipId: payment.serviceReferenceId,
    referenceDate,
  });

  if (!um) {
    throw buildMembershipError(404, "UserMembership record not found for allocation", "NOT_FOUND");
  }

  const paymentIdStr = payment._id.toString();
  const plain = um.toObject();

  const existingAllocated = (plain.installments || [])
    .filter((i) => i.paymentId?.toString() === paymentIdStr)
    .sort((a, b) => a.year - b.year || a.month - b.month);

  if (existingAllocated.length > 0) {
    return {
      alreadyAllocated: true,
      allocatedInstallments: existingAllocated,
      userMembership: um,
    };
  }

  const monthlyFee = plain.membershipSnapshot.monthlyFee;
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

  const sortedInstallments = [...(plain.installments || [])].sort(
    (a, b) => a.year - b.year || a.month - b.month
  );
  const unpaidSlots = sortedInstallments.filter(
    (slot) => (slot.status === "UNPAID" || slot.status === "OVERDUE") && !slot.paymentId
  );

  if (unpaidSlots.length < monthsCount) {
    throw buildMembershipError(
      409,
      `Only ${unpaidSlots.length} unpaid installment(s) remain, cannot allocate ${monthsCount}`,
      "INSUFFICIENT_UNPAID_INSTALLMENTS"
    );
  }

  const targetKeys = new Set(
    unpaidSlots.slice(0, monthsCount).map((slot) => `${slot.year}-${slot.month}`)
  );
  const paidAt = payment.receivedAt ? new Date(payment.receivedAt) : new Date();

  const nextInstallments = sortedInstallments.map((slot) => {
    if (!targetKeys.has(`${slot.year}-${slot.month}`)) return slot;
    return {
      ...slot,
      status: "PAID",
      paymentId: payment._id,
      paidAt,
    };
  });

  const nextSummary = reconcileInstallmentsAndSummary(
    { ...plain, installments: nextInstallments },
    referenceDate
  );

  const updatedUm = await UserMembership.findOneAndUpdate(
    {
      _id: um._id,
      "installments.paymentId": { $ne: payment._id },
      unpaidMonths: { $gte: monthsCount },
    },
    {
      $set: {
        installments: nextSummary.installments,
        totalMonths: nextSummary.totalMonths,
        paidMonths: nextSummary.paidMonths,
        unpaidMonths: nextSummary.unpaidMonths,
        totalPaid: nextSummary.totalPaid,
        remainingAmount: nextSummary.remainingAmount,
        status: nextSummary.status,
      },
    },
    { new: true }
  );

  if (!updatedUm) {
    const latest = await UserMembership.findById(um._id).lean();
    const racedEntries = (latest?.installments || []).filter(
      (e) => e.paymentId?.toString() === paymentIdStr
    );
    if (racedEntries.length > 0) {
      return {
        alreadyAllocated: true,
        allocatedInstallments: racedEntries,
        userMembership: latest,
      };
    }
    throw buildMembershipError(
      409,
      "Concurrent installment allocation detected; retry safely",
      "ALLOCATION_CONFLICT"
    );
  }

  const allocatedInstallments = updatedUm
    .toObject()
    .installments.filter((i) => targetKeys.has(`${i.year}-${i.month}`))
    .sort((a, b) => a.year - b.year || a.month - b.month);

  return {
    alreadyAllocated: false,
    allocatedInstallments,
    userMembership: updatedUm,
  };
};

/**
 * Validates whether a refund amount can cleanly revert whole calendar-month installments
 * linked to the specified payment inside `UserMembership.installments`.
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
  const paymentIdStr = payment._id.toString();
  const allocatedPaid = (um.installments || [])
    .filter((i) => i.status === "PAID" && i.paymentId?.toString() === paymentIdStr)
    .sort((a, b) => b.year - a.year || b.month - a.month);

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
  const um = await UserMembership.findById(userMembershipId);
  if (!um) {
    throw buildMembershipError(404, "UserMembership record not found", "NOT_FOUND");
  }

  const plain = um.toObject();
  const paymentIdStr = paymentId.toString();
  const matching = (plain.installments || [])
    .filter((i) => i.status === "PAID" && i.paymentId?.toString() === paymentIdStr)
    .sort((a, b) => b.year - a.year || b.month - a.month);

  if (matching.length < monthsToRevert) {
    throw buildMembershipError(
      409,
      "Linked paid installments changed concurrently during refund reversal",
      "REFUND_REVERT_CONFLICT"
    );
  }

  const toRevert = matching.slice(0, monthsToRevert);
  const revertKeys = new Set(toRevert.map((s) => `${s.year}-${s.month}`));

  const nextInstallments = (plain.installments || []).map((slot) => {
    if (!revertKeys.has(`${slot.year}-${slot.month}`)) return slot;
    return {
      ...slot,
      status: isCalendarMonthBefore(slot.year, slot.month, referenceDate) ? "OVERDUE" : "UNPAID",
      paymentId: null,
      paidAt: null,
    };
  });

  const nextSummary = reconcileInstallmentsAndSummary(
    { ...plain, installments: nextInstallments },
    referenceDate
  );

  const updatedUm = await UserMembership.findOneAndUpdate(
    {
      _id: um._id,
      paidMonths: um.paidMonths,
    },
    {
      $set: {
        installments: nextSummary.installments,
        totalMonths: nextSummary.totalMonths,
        paidMonths: nextSummary.paidMonths,
        unpaidMonths: nextSummary.unpaidMonths,
        totalPaid: nextSummary.totalPaid,
        remainingAmount: nextSummary.remainingAmount,
        status: nextSummary.status,
      },
    },
    { new: true }
  );

  if (!updatedUm) {
    throw buildMembershipError(
      409,
      "Membership ledger modified concurrently during refund reversal",
      "REFUND_REVERT_CONFLICT"
    );
  }

  return {
    revertedCount: toRevert.length,
    revertedInstallments: toRevert.map((s) => ({ month: s.month, year: s.year })),
    userMembership: updatedUm,
  };
};
