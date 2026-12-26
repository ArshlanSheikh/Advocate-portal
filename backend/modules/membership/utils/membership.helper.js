import mongoose from "mongoose";

export const buildMembershipError = (status, message, errorCode = "MEMBERSHIP_ERROR") => {
  const err = new Error(message);
  err.status = status;
  err.errorCode = errorCode;
  return err;
};

export const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(String(id || ""));

export const assertPositiveIntegerPaise = (value, fieldName = "monthlyFee") => {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw buildMembershipError(
      400,
      `${fieldName} must be a positive integer in paise (e.g., 50000 for INR 500)`,
      [fieldName]
    );
  }
  return num;
};

export const assertPositiveIntegerMonths = (value, fieldName = "monthsCount") => {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw buildMembershipError(400, `${fieldName} must be a positive whole number`, [fieldName]);
  }
  return num;
};

/**
 * Extracts calendar { year, month } (1-12) using UTC so timezone offsets never shift
 * ISO midnight strings ("2027-01-01" or Date objects) across month boundaries.
 */
export const extractCalendarYearMonth = (dateInput) => {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) {
    throw buildMembershipError(400, "Invalid date supplied", ["date"]);
  }
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
  };
};

/**
 * Normalizes a calendar date-only input ("YYYY-MM-DD" or ISO) cleanly to UTC start/end of day.
 */
export const parseUtcDate = (input, endOfDay = false) => {
  if (input === undefined || input === null || input === "") return null;
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) return null;
    return input;
  }
  const str = String(input).trim();
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (dateOnlyMatch) {
    const y = Number(dateOnlyMatch[1]);
    const m = Number(dateOnlyMatch[2]) - 1;
    const day = Number(dateOnlyMatch[3]);
    return endOfDay
      ? new Date(Date.UTC(y, m, day, 23, 59, 59, 999))
      : new Date(Date.UTC(y, m, day, 0, 0, 0, 0));
  }
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

/**
 * Generates an inclusive calendar-month sequence between startDate and endDate.
 * Avoids fixed 30-day approximations and Date#setMonth day-31 overflow/leap-year bugs.
 *
 * Example: Jan 15, 2027 -> Nov 14, 2027 returns 11 entries (2027-01 .. 2027-11).
 */
export const generateCalendarMonthRange = (startDate, endDate) => {
  const start = extractCalendarYearMonth(startDate);
  const end = extractCalendarYearMonth(endDate);

  const startOrd = start.year * 12 + (start.month - 1);
  const endOrd = end.year * 12 + (end.month - 1);

  if (endOrd < startOrd) {
    throw buildMembershipError(400, "endDate must not be earlier than startDate", ["startDate", "endDate"]);
  }

  const months = [];
  let y = start.year;
  let m = start.month;
  while (y * 12 + (m - 1) <= endOrd) {
    months.push({ year: y, month: m });
    if (m === 12) {
      y += 1;
      m = 1;
    } else {
      m += 1;
    }
  }
  return months;
};

export const isCalendarMonthBefore = (year, month, refDate = new Date()) => {
  const cur = extractCalendarYearMonth(refDate);
  return year < cur.year || (year === cur.year && month < cur.month);
};

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export const formatMonthLabel = (year, month) =>
  `${MONTH_NAMES[(month - 1) % 12] || month} ${year}`;

export const computePlanStatus = ({ startDate, endDate, manualInactive = false }, now = new Date()) => {
  if (manualInactive) return "INACTIVE";
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (now < start) return "UPCOMING";
  if (now > end) return "EXPIRED";
  return "ACTIVE";
};

/**
 * Executes work inside an ACID MongoDB transaction when connected to a replica set
 * / MongoMemoryReplSet, and executes cleanly without crashing on standalone nodes.
 */
export const runInOptionalTransaction = async (workFn) => {
  const client = mongoose.connection?.getClient?.();
  const topologyType = client?.topology?.description?.type;
  const supportsTransactions = topologyType && topologyType !== "Single";

  if (!supportsTransactions) {
    return workFn(null);
  }

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await workFn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
};

export const buildPagination = (query = {}, defaultLimit = 15, maxLimit = 50) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number(query.limit) || defaultLimit));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
};
