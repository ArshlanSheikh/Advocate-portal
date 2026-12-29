import mongoose from "mongoose";
import Payment, {
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  SERVICE_TYPES,
} from "../models/payment.model.js";
import Refund from "../models/refund.model.js";
import User from "../../users/user.model.js";
import UserProfile from "../../users/userProfile.model.js";
import { AuditLog } from "../../users/admin/admin.model.js";
import UserMembership from "../../membership/models/userMembership.model.js";
import { buildPagination, buildPaymentError } from "../utils/payment.helper.js";

const COLLECTED_STATUSES = ["SUCCESS", "PARTIALLY_REFUNDED", "REFUNDED"];
const ALLOWED_TIMELINES = [
  "today",
  "yesterday",
  "this_week",
  "this_month",
  "last_month",
  "this_year",
  "custom",
  "all_time",
];
const METHOD_FILTER_VALUES = Array.from(new Set([...PAYMENT_METHODS, "CHEQUE"]));

const escapeRegex = (val) => String(val).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const parseCalendarDateUtc = (input, endOfDay = false) => {
  if (!input) return null;
  const raw = String(input).trim();
  const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (ymd) {
    const y = Number(ymd[1]);
    const m = Number(ymd[2]) - 1;
    const d = Number(ymd[3]);
    const dt = endOfDay
      ? new Date(Date.UTC(y, m, d, 23, 59, 59, 999))
      : new Date(Date.UTC(y, m, d, 0, 0, 0, 0));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m || dt.getUTCDate() !== d) {
      return null;
    }
    return dt;
  }
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export const resolveTimelineRange = (query = {}, now = new Date()) => {
  const timeline = String(query.timeline || "all_time").trim().toLowerCase();
  if (!ALLOWED_TIMELINES.includes(timeline)) {
    throw buildPaymentError(400, `Unsupported timeline filter: ${timeline}`, ["timeline"]);
  }

  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const d = now.getUTCDate();

  const startOfToday = new Date(Date.UTC(y, m, d, 0, 0, 0, 0));
  const endOfToday = new Date(Date.UTC(y, m, d, 23, 59, 59, 999));

  switch (timeline) {
    case "today":
      return { timeline, startDate: startOfToday, endDate: endOfToday, granularity: "hourly" };
    case "yesterday": {
      const yStart = new Date(Date.UTC(y, m, d - 1, 0, 0, 0, 0));
      const yEnd = new Date(Date.UTC(y, m, d - 1, 23, 59, 59, 999));
      return { timeline, startDate: yStart, endDate: yEnd, granularity: "hourly" };
    }
    case "this_week": {
      const dayOfWeek = now.getUTCDay(); // 0 Sun .. 6 Sat
      const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
      const wStart = new Date(Date.UTC(y, m, d - diffToMonday, 0, 0, 0, 0));
      return { timeline, startDate: wStart, endDate: endOfToday, granularity: "daily" };
    }
    case "this_month": {
      const mStart = new Date(Date.UTC(y, m, 1, 0, 0, 0, 0));
      return { timeline, startDate: mStart, endDate: endOfToday, granularity: "daily" };
    }
    case "last_month": {
      const lmStart = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0, 0));
      const lmEnd = new Date(Date.UTC(y, m, 0, 23, 59, 59, 999));
      return { timeline, startDate: lmStart, endDate: lmEnd, granularity: "daily" };
    }
    case "this_year": {
      const yStart = new Date(Date.UTC(y, 0, 1, 0, 0, 0, 0));
      return { timeline, startDate: yStart, endDate: endOfToday, granularity: "monthly" };
    }
    case "custom": {
      const start = query.startDate ? parseCalendarDateUtc(query.startDate, false) : null;
      const end = query.endDate ? parseCalendarDateUtc(query.endDate, true) : null;
      if ((query.startDate && !start) || (query.endDate && !end)) {
        throw buildPaymentError(400, "Invalid custom date range supplied", ["startDate", "endDate"]);
      }
      if (start && end && end < start) {
        throw buildPaymentError(400, "endDate must be on or after startDate", ["endDate"]);
      }
      const spanDays =
        start && end ? Math.ceil((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)) : 60;
      return {
        timeline,
        startDate: start,
        endDate: end,
        granularity: spanDays <= 45 ? "daily" : "monthly",
      };
    }
    default:
      return { timeline: "all_time", startDate: null, endDate: null, granularity: "monthly" };
  }
};

const buildAdminPaymentContext = async (query = {}) => {
  const { timeline, startDate, endDate, granularity } = resolveTimelineRange(query);

  const method = String(query.paymentMethod || "ALL").trim().toUpperCase();
  const service = String(query.serviceType || "ALL").trim().toUpperCase();
  const status = String(query.paymentStatus || "ALL").trim().toUpperCase();
  const userIdRaw = String(query.userId || "").trim();
  const search = String(query.search || "").trim();

  if (method !== "ALL" && !METHOD_FILTER_VALUES.includes(method)) {
    throw buildPaymentError(400, `Invalid paymentMethod filter: ${method}`, ["paymentMethod"]);
  }
  if (service !== "ALL" && !SERVICE_TYPES.includes(service)) {
    throw buildPaymentError(400, `Invalid serviceType filter: ${service}`, ["serviceType"]);
  }
  if (status !== "ALL" && !PAYMENT_STATUSES.includes(status)) {
    throw buildPaymentError(400, `Invalid paymentStatus filter: ${status}`, ["paymentStatus"]);
  }
  if (userIdRaw && !mongoose.Types.ObjectId.isValid(userIdRaw)) {
    throw buildPaymentError(400, "Invalid userId filter", ["userId"]);
  }

  const baseMatch = {};
  if (method !== "ALL") baseMatch.paymentMethod = method;
  if (service !== "ALL") baseMatch.serviceType = service;
  if (status !== "ALL") baseMatch.paymentStatus = status;
  if (userIdRaw) baseMatch.userId = new mongoose.Types.ObjectId(userIdRaw);

  if (search) {
    const safeRegex = new RegExp(escapeRegex(search), "i");
    const matchedUsers = await User.find({
      $or: [
        { fullName: safeRegex },
        { email: safeRegex },
        { mobile: safeRegex },
      ],
    })
      .select("_id")
      .limit(100)
      .lean();

    const searchClauses = [
      { paymentReference: safeRegex },
      { providerOrderId: safeRegex },
      { providerPaymentId: safeRegex },
      { receiptNumber: safeRegex },
      { transactionReference: safeRegex },
      { serviceReferenceId: safeRegex },
    ];

    if (matchedUsers.length > 0) {
      searchClauses.push({ userId: { $in: matchedUsers.map((u) => u._id) } });
    }
    if (mongoose.Types.ObjectId.isValid(search)) {
      const objId = new mongoose.Types.ObjectId(search);
      searchClauses.push({ _id: objId });
      searchClauses.push({ userId: objId });
    }

    baseMatch.$or = searchClauses;
  }

  const dateMatch = {};
  if (startDate || endDate) {
    dateMatch.effectiveDate = {};
    if (startDate) dateMatch.effectiveDate.$gte = startDate;
    if (endDate) dateMatch.effectiveDate.$lte = endDate;
  }

  const preStages = [];
  if (Object.keys(baseMatch).length > 0) {
    preStages.push({ $match: baseMatch });
  }
  // Canonical timestamp: receivedAt for settled transactions, falling back to createdAt
  preStages.push({
    $addFields: {
      effectiveDate: { $ifNull: ["$receivedAt", "$createdAt"] },
    },
  });
  if (Object.keys(dateMatch).length > 0) {
    preStages.push({ $match: dateMatch });
  }

  return {
    timeline,
    startDate,
    endDate,
    granularity,
    preStages,
    filters: { method, service, status, userId: userIdRaw || null, search },
  };
};

export const getPaymentOverview = async (query = {}) => {
  const { preStages, timeline, startDate, endDate } = await buildAdminPaymentContext(query);

  const isCollectedExpr = { $in: ["$paymentStatus", COLLECTED_STATUSES] };

  const [agg] = await Payment.aggregate([
    ...preStages,
    {
      $group: {
        _id: null,
        totalRecords: { $sum: 1 },
        grossCollection: {
          $sum: { $cond: [isCollectedExpr, "$amount", 0] },
        },
        totalTransactions: {
          $sum: { $cond: [isCollectedExpr, 1, 0] },
        },
        onlineCollection: {
          $sum: {
            $cond: [
              { $and: [isCollectedExpr, { $eq: ["$paymentMethod", "ONLINE"] }] },
              "$amount",
              0,
            ],
          },
        },
        onlineTransactions: {
          $sum: {
            $cond: [
              { $and: [isCollectedExpr, { $eq: ["$paymentMethod", "ONLINE"] }] },
              1,
              0,
            ],
          },
        },
        offlineCollection: {
          $sum: {
            $cond: [
              { $and: [isCollectedExpr, { $ne: ["$paymentMethod", "ONLINE"] }] },
              "$amount",
              0,
            ],
          },
        },
        offlineTransactions: {
          $sum: {
            $cond: [
              { $and: [isCollectedExpr, { $ne: ["$paymentMethod", "ONLINE"] }] },
              1,
              0,
            ],
          },
        },
        pendingCount: {
          $sum: { $cond: [{ $eq: ["$paymentStatus", "PENDING"] }, 1, 0] },
        },
        pendingAmount: {
          $sum: { $cond: [{ $eq: ["$paymentStatus", "PENDING"] }, "$amount", 0] },
        },
        failedCount: {
          $sum: { $cond: [{ $eq: ["$paymentStatus", "FAILED"] }, 1, 0] },
        },
        failedAmount: {
          $sum: { $cond: [{ $eq: ["$paymentStatus", "FAILED"] }, "$amount", 0] },
        },
        cancelledCount: {
          $sum: { $cond: [{ $eq: ["$paymentStatus", "CANCELLED"] }, 1, 0] },
        },
        cancelledAmount: {
          $sum: { $cond: [{ $eq: ["$paymentStatus", "CANCELLED"] }, "$amount", 0] },
        },
        totalRefunds: {
          $sum: { $cond: [isCollectedExpr, "$refundedAmount", 0] },
        },
        refundedTransactionsCount: {
          $sum: {
            $cond: [
              { $and: [isCollectedExpr, { $gt: ["$refundedAmount", 0] }] },
              1,
              0,
            ],
          },
        },
      },
    },
  ]);

  const stats = agg || {
    totalRecords: 0,
    grossCollection: 0,
    totalTransactions: 0,
    onlineCollection: 0,
    onlineTransactions: 0,
    offlineCollection: 0,
    offlineTransactions: 0,
    pendingCount: 0,
    pendingAmount: 0,
    failedCount: 0,
    failedAmount: 0,
    cancelledCount: 0,
    cancelledAmount: 0,
    totalRefunds: 0,
    refundedTransactionsCount: 0,
  };

  const netCollection = Math.max(0, stats.grossCollection - stats.totalRefunds);

  return {
    timeline,
    startDate,
    endDate,
    overview: {
      grossCollection: stats.grossCollection,
      totalTransactions: stats.totalTransactions,
      onlineCollection: stats.onlineCollection,
      onlineTransactions: stats.onlineTransactions,
      offlineCollection: stats.offlineCollection,
      offlineTransactions: stats.offlineTransactions,
      pendingCount: stats.pendingCount,
      pendingAmount: stats.pendingAmount,
      failedCount: stats.failedCount,
      failedAmount: stats.failedAmount,
      cancelledCount: stats.cancelledCount,
      cancelledAmount: stats.cancelledAmount,
      totalRefunds: stats.totalRefunds,
      refundedTransactionsCount: stats.refundedTransactionsCount,
      netCollection,
      totalRecords: stats.totalRecords,
    },
  };
};

export const getPaymentAnalytics = async (query = {}) => {
  const { preStages, timeline, startDate, endDate, granularity } = await buildAdminPaymentContext(query);

  const trendFormat =
    granularity === "hourly"
      ? "%Y-%m-%d %H:00"
      : granularity === "daily"
      ? "%Y-%m-%d"
      : "%Y-%m";

  const [facets] = await Payment.aggregate([
    ...preStages,
    {
      $facet: {
        trend: [
          { $match: { paymentStatus: { $in: COLLECTED_STATUSES } } },
          {
            $group: {
              _id: { $dateToString: { format: trendFormat, date: "$effectiveDate", timezone: "UTC" } },
              grossAmount: { $sum: "$amount" },
              refundedAmount: { $sum: "$refundedAmount" },
              netAmount: { $sum: { $subtract: ["$amount", "$refundedAmount"] } },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ],
        byMethod: [
          { $match: { paymentStatus: { $in: COLLECTED_STATUSES } } },
          {
            $group: {
              _id: "$paymentMethod",
              grossAmount: { $sum: "$amount" },
              refundedAmount: { $sum: "$refundedAmount" },
              netAmount: { $sum: { $subtract: ["$amount", "$refundedAmount"] } },
              count: { $sum: 1 },
            },
          },
        ],
        byService: [
          { $match: { paymentStatus: { $in: COLLECTED_STATUSES } } },
          {
            $group: {
              _id: "$serviceType",
              grossAmount: { $sum: "$amount" },
              refundedAmount: { $sum: "$refundedAmount" },
              netAmount: { $sum: { $subtract: ["$amount", "$refundedAmount"] } },
              count: { $sum: 1 },
            },
          },
        ],
        byStatus: [
          {
            $group: {
              _id: "$paymentStatus",
              count: { $sum: 1 },
              amount: { $sum: "$amount" },
              refundedAmount: { $sum: "$refundedAmount" },
              netAmount: {
                $sum: {
                  $cond: [
                    { $in: ["$paymentStatus", COLLECTED_STATUSES] },
                    { $subtract: ["$amount", "$refundedAmount"] },
                    "$amount",
                  ],
                },
              },
            },
          },
        ],
      },
    },
  ]);

  const rawByMethod = facets?.byMethod || [];
  const totalMethodGross = rawByMethod.reduce((acc, m) => acc + m.grossAmount, 0);
  const methodMap = new Map(rawByMethod.map((m) => [m._id, m]));

  const byMethod = ["ONLINE", "CASH", "BANK_TRANSFER", "CHEQUE", "OTHER"].map((method) => {
    const row = methodMap.get(method);
    const grossAmount = row?.grossAmount || 0;
    const netAmount = row?.netAmount || 0;
    const count = row?.count || 0;
    const percentage =
      totalMethodGross > 0 ? Number(((grossAmount / totalMethodGross) * 100).toFixed(1)) : 0;
    return {
      method,
      grossAmount,
      refundedAmount: row?.refundedAmount || 0,
      netAmount,
      count,
      percentage,
    };
  });

  const rawByService = facets?.byService || [];
  const totalServiceGross = rawByService.reduce((acc, s) => acc + s.grossAmount, 0);
  const serviceMap = new Map(rawByService.map((s) => [s._id, s]));
  const allServices = Array.from(new Set([...SERVICE_TYPES, ...rawByService.map((s) => s._id)]));

  const byService = allServices.map((serviceType) => {
    const row = serviceMap.get(serviceType);
    const grossAmount = row?.grossAmount || 0;
    const netAmount = row?.netAmount || 0;
    const count = row?.count || 0;
    const percentage =
      totalServiceGross > 0 ? Number(((grossAmount / totalServiceGross) * 100).toFixed(1)) : 0;
    return {
      serviceType,
      grossAmount,
      refundedAmount: row?.refundedAmount || 0,
      netAmount,
      count,
      percentage,
    };
  });

  const rawByStatus = facets?.byStatus || [];
  const statusMap = new Map(rawByStatus.map((s) => [s._id, s]));
  const byStatus = PAYMENT_STATUSES.map((status) => {
    const row = statusMap.get(status);
    return {
      status,
      count: row?.count || 0,
      amount: row?.amount || 0,
      refundedAmount: row?.refundedAmount || 0,
      netAmount: row?.netAmount || 0,
    };
  });

  const trend = (facets?.trend || []).map((t) => ({
    bucket: t._id,
    grossAmount: t.grossAmount,
    refundedAmount: t.refundedAmount,
    netAmount: t.netAmount,
    count: t.count,
  }));

  return {
    timeline,
    startDate,
    endDate,
    granularity,
    trend,
    byMethod,
    byService,
    byStatus,
  };
};

export const getPayments = async (query = {}) => {
  const { preStages, timeline, startDate, endDate } = await buildAdminPaymentContext(query);
  const { page, limit, skip } = buildPagination(query, 15, 100);

  const [res] = await Payment.aggregate([
    ...preStages,
    { $sort: { effectiveDate: -1, createdAt: -1 } },
    {
      $facet: {
        totalCount: [{ $count: "total" }],
        items: [
          { $skip: skip },
          { $limit: limit },
          {
            $lookup: {
              from: "users",
              localField: "userId",
              foreignField: "_id",
              as: "userDoc",
              pipeline: [
                { $project: { _id: 1, fullName: 1, email: 1, mobile: 1, role: 1 } },
              ],
            },
          },
          { $unwind: { path: "$userDoc", preserveNullAndEmptyArrays: true } },
          {
            $project: {
              _id: 1,
              paymentReference: 1,
              userId: 1,
              user: "$userDoc",
              amount: 1,
              refundedAmount: 1,
              netAmount: { $subtract: ["$amount", "$refundedAmount"] },
              currency: 1,
              serviceType: 1,
              serviceReferenceId: 1,
              paymentMethod: 1,
              paymentProvider: 1,
              paymentStatus: 1,
              providerOrderId: 1,
              providerPaymentId: 1,
              receiptNumber: 1,
              transactionReference: 1,
              receivedAt: 1,
              createdAt: 1,
              updatedAt: 1,
              effectiveDate: 1,
              remarks: 1,
            },
          },
        ],
      },
    },
  ]);

  const totalRecords = res?.totalCount?.[0]?.total || 0;
  const totalPages = Math.ceil(totalRecords / limit) || 1;

  return {
    timeline,
    startDate,
    endDate,
    payments: res?.items || [],
    pagination: {
      page,
      limit,
      totalRecords,
      totalPages,
    },
  };
};

export const getPaymentDetails = async (paymentId) => {
  if (!mongoose.Types.ObjectId.isValid(String(paymentId || ""))) {
    throw buildPaymentError(400, "Invalid payment ID", ["id"]);
  }

  const payment = await Payment.findById(paymentId)
    .populate("recordedBy", "fullName email role")
    .lean();

  if (!payment) {
    throw buildPaymentError(404, "Payment record not found", "PAYMENT_NOT_FOUND");
  }

  const [user, profile, refunds, auditLogs] = await Promise.all([
    User.findById(payment.userId)
      .select("_id fullName email mobile role accountStatus")
      .lean(),
    UserProfile.findOne({ userId: payment.userId })
      .select("professionalDesignation barCouncilNumber chamberAddress")
      .lean(),
    Refund.find({ paymentId: payment._id })
      .populate("requestedBy", "fullName role")
      .populate("processedBy", "fullName role")
      .sort({ createdAt: -1 })
      .lean(),
    AuditLog.find({ targetId: payment._id.toString() })
      .populate("actorId", "fullName role")
      .sort({ createdAt: 1 })
      .limit(50)
      .lean(),
  ]);

  // Read-only service hydration without calling any mutating service functions
  let serviceInfo = {
    serviceType: payment.serviceType,
    serviceReferenceId: payment.serviceReferenceId,
    metadata: payment.metadata || {},
    moduleAvailable: false,
    membership: null,
    allocatedInstallments: [],
  };

  if (
    payment.serviceType === "MEMBERSHIP" &&
    payment.serviceReferenceId &&
    mongoose.Types.ObjectId.isValid(payment.serviceReferenceId)
  ) {
    const um = await UserMembership.findById(payment.serviceReferenceId)
      .select("membershipId membershipSnapshot status totalPaid remainingAmount paidMonths unpaidMonths totalMonths installments")
      .lean();

    if (um) {
      const linkedInstallments = (um.installments || [])
        .filter((inst) => inst.paymentId?.toString() === payment._id.toString())
        .sort((a, b) => a.year - b.year || a.month - b.month)
        .map((inst) => ({
          month: inst.month,
          year: inst.year,
          amount: inst.amount,
          status: inst.status,
          paidAt: inst.paidAt,
        }));

      serviceInfo = {
        serviceType: "MEMBERSHIP",
        serviceReferenceId: payment.serviceReferenceId,
        metadata: payment.metadata || {},
        moduleAvailable: true,
        membership: {
          userMembershipId: um._id,
          membershipId: um.membershipId,
          planName: um.membershipSnapshot?.name || payment.metadata?.membershipName || null,
          applicableRole: um.membershipSnapshot?.applicableRole || null,
          monthlyFee: um.membershipSnapshot?.monthlyFee || null,
          totalMonths: um.totalMonths,
          paidMonths: um.paidMonths,
          unpaidMonths: um.unpaidMonths,
          status: um.status,
        },
        allocatedInstallments: linkedInstallments,
      };
    }
  }

  // Build verifiable lifecycle events strictly from stored Payment/Refund/Audit data
  const lifecycleEvents = [];
  if (payment.createdAt) {
    lifecycleEvents.push({
      event: "PAYMENT_CREATED",
      label: payment.paymentMethod === "ONLINE" ? "Online Order Created" : "Payment Record Created",
      timestamp: payment.createdAt,
      details: `${payment.paymentReference} (${payment.paymentMethod})`,
    });
  }

  if (payment.paymentMethod === "ONLINE" && payment.providerOrderId) {
    lifecycleEvents.push({
      event: "GATEWAY_INITIATED",
      label: "Razorpay Order Initiated",
      timestamp: payment.createdAt,
      details: `Order ID: ${payment.providerOrderId}`,
    });
  }

  if (payment.receivedAt && ["SUCCESS", "PARTIALLY_REFUNDED", "REFUNDED"].includes(payment.paymentStatus)) {
    lifecycleEvents.push({
      event: "PAYMENT_COMPLETED",
      label: payment.paymentMethod === "ONLINE" ? "Payment Verified / Captured" : "Offline Payment Recorded",
      timestamp: payment.receivedAt,
      details: payment.receiptNumber ? `Receipt: ${payment.receiptNumber}` : null,
    });
  }

  if (Array.isArray(payment.webhookEvents) && payment.webhookEvents.length > 0) {
    lifecycleEvents.push({
      event: "WEBHOOK_RECORDED",
      label: "Gateway Webhook Processed",
      timestamp: payment.updatedAt || payment.receivedAt || payment.createdAt,
      details: payment.webhookEvents.join(", "),
    });
  }

  if (payment.callbackStatus && payment.callbackStatus !== "NOT_APPLICABLE") {
    lifecycleEvents.push({
      event: `SERVICE_CALLBACK_${payment.callbackStatus}`,
      label: `Service Sync (${payment.serviceType}): ${payment.callbackStatus}`,
      timestamp: payment.updatedAt || payment.receivedAt || payment.createdAt,
      details: payment.callbackError || null,
    });
  }

  if (payment.paymentStatus === "FAILED") {
    lifecycleEvents.push({
      event: "PAYMENT_FAILED",
      label: "Payment Failed / Expired",
      timestamp: payment.updatedAt || payment.createdAt,
      details: payment.remarks || null,
    });
  }

  if (payment.paymentStatus === "CANCELLED") {
    lifecycleEvents.push({
      event: "PAYMENT_CANCELLED",
      label: "Pending Order Cancelled",
      timestamp: payment.updatedAt || payment.createdAt,
      details: payment.remarks || null,
    });
  }

  for (const rf of refunds) {
    lifecycleEvents.push({
      event: "REFUND_RECORDED",
      label: `Refund Processed (${rf.refundReference})`,
      timestamp: rf.processedAt || rf.createdAt,
      details: `${rf.refundMethod} • ${rf.reason}`,
    });
  }

  for (const log of auditLogs) {
    lifecycleEvents.push({
      event: log.action,
      label: `Audit: ${log.action}`,
      timestamp: log.createdAt,
      details: log.actorId ? `By ${log.actorId.fullName} (${log.actorRole})` : log.actorRole,
    });
  }

  lifecycleEvents.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

  return {
    payment: {
      _id: payment._id,
      paymentReference: payment.paymentReference,
      amount: payment.amount,
      refundedAmount: payment.refundedAmount,
      netAmount: Math.max(0, payment.amount - payment.refundedAmount),
      currency: payment.currency,
      paymentStatus: payment.paymentStatus,
      paymentMethod: payment.paymentMethod,
      paymentProvider: payment.paymentProvider,
      serviceType: payment.serviceType,
      serviceReferenceId: payment.serviceReferenceId,
      receiptNumber: payment.receiptNumber,
      transactionReference: payment.transactionReference,
      remarks: payment.remarks,
      createdAt: payment.createdAt,
      receivedAt: payment.receivedAt,
      updatedAt: payment.updatedAt,
      expiresAt: payment.expiresAt || null,
      effectiveDate: payment.receivedAt || payment.createdAt,
    },
    user: user
      ? {
          _id: user._id,
          fullName: user.fullName,
          email: user.email,
          mobile: user.mobile,
          role: user.role,
          accountStatus: user.accountStatus,
          designation: profile?.professionalDesignation || user.role,
          barCouncilNumber: profile?.barCouncilNumber || null,
        }
      : null,
    onlineInfo:
      payment.paymentMethod === "ONLINE"
        ? {
            paymentProvider: payment.paymentProvider,
            providerOrderId: payment.providerOrderId,
            providerPaymentId: payment.providerPaymentId,
            transactionReference: payment.transactionReference,
            receiptNumber: payment.receiptNumber,
            callbackStatus: payment.callbackStatus,
            callbackError: payment.callbackError || null,
            webhookEvents: payment.webhookEvents || [],
            createdAt: payment.createdAt,
            receivedAt: payment.receivedAt,
            expiresAt: payment.expiresAt || null,
          }
        : null,
    offlineInfo:
      payment.paymentMethod !== "ONLINE"
        ? {
            paymentMethod: payment.paymentMethod,
            receiptNumber: payment.receiptNumber,
            transactionReference: payment.transactionReference,
            recordedBy: payment.recordedBy || null,
            receivedAt: payment.receivedAt || payment.createdAt,
            remarks: payment.remarks || "",
            metadata: payment.metadata || {},
          }
        : null,
    serviceInfo,
    refunds,
    lifecycleEvents,
  };
};

const escapeCsvCell = (val) => {
  const s = val === null || val === undefined ? "" : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
};

export const exportPaymentsCsv = async (query = {}) => {
  const [{ overview }, { preStages }] = await Promise.all([
    getPaymentOverview(query),
    buildAdminPaymentContext(query),
  ]);

  const rows = await Payment.aggregate([
    ...preStages,
    { $sort: { effectiveDate: -1, createdAt: -1 } },
    { $limit: 5000 },
    {
      $lookup: {
        from: "users",
        localField: "userId",
        foreignField: "_id",
        as: "userDoc",
        pipeline: [{ $project: { fullName: 1, email: 1, mobile: 1, role: 1 } }],
      },
    },
    { $unwind: { path: "$userDoc", preserveNullAndEmptyArrays: true } },
    {
      $project: {
        paymentReference: 1,
        amount: 1,
        refundedAmount: 1,
        currency: 1,
        serviceType: 1,
        paymentMethod: 1,
        paymentStatus: 1,
        receiptNumber: 1,
        transactionReference: 1,
        providerOrderId: 1,
        providerPaymentId: 1,
        effectiveDate: 1,
        user: "$userDoc",
      },
    },
  ]);

  const header = [
    "Transaction ID",
    "Receipt Number",
    "User Name",
    "Email",
    "Mobile",
    "Role",
    "Service",
    "Method",
    "Status",
    "Gross Amount (INR)",
    "Refunded (INR)",
    "Net Amount (INR)",
    "Payment Date (UTC)",
    "Gateway Order ID",
    "Gateway Payment / Offline Ref",
  ];

  const lines = [
    header.map(escapeCsvCell).join(","),
    ...rows.map((r) =>
      [
        r.paymentReference,
        r.receiptNumber || "",
        r.user?.fullName || "",
        r.user?.email || "",
        r.user?.mobile || "",
        r.user?.role || "",
        r.serviceType,
        r.paymentMethod,
        r.paymentStatus,
        (Number(r.amount || 0) / 100).toFixed(2),
        (Number(r.refundedAmount || 0) / 100).toFixed(2),
        (Math.max(0, Number(r.amount || 0) - Number(r.refundedAmount || 0)) / 100).toFixed(2),
        r.effectiveDate ? new Date(r.effectiveDate).toISOString() : "",
        r.providerOrderId || "",
        r.providerPaymentId || r.transactionReference || "",
      ]
        .map(escapeCsvCell)
        .join(",")
    ),
    "",
    ["Summary", "Gross Collection (INR)", "Total Refunds (INR)", "Net Collection (INR)", "Successful Count", "Pending Count"]
      .map(escapeCsvCell)
      .join(","),
    [
      "Filtered Totals",
      (overview.grossCollection / 100).toFixed(2),
      (overview.totalRefunds / 100).toFixed(2),
      (overview.netCollection / 100).toFixed(2),
      overview.totalTransactions,
      overview.pendingCount,
    ]
      .map(escapeCsvCell)
      .join(","),
  ];

  return lines.join("\r\n");
};
