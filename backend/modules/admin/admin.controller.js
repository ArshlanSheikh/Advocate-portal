import User from "../users/user.model.js";
import { Membership, MembershipApplication } from "../memberships/membership.model.js";
import Payment from "../payments/payment.model.js";
import Notice from "../notices/notice.model.js";
import Event from "../events/event.model.js";
import { AuditLog, SiteSetting } from "./admin.model.js";

const getAdminOverview = async (_req, res, next) => {
  try {
    const [
      totalMembers,
      activeMemberships,
      pendingApplications,
      expiredMemberships,
      verifiedRevenueAgg,
      pendingPayments,
      latestRegistrations,
      recentNotices,
      upcomingEvents,
    ] = await Promise.all([
      User.countDocuments({ role: "member" }),
      Membership.countDocuments({ status: "active" }),
      MembershipApplication.countDocuments({ status: { $in: ["submitted", "under_review", "payment_pending"] } }),
      Membership.countDocuments({ status: "expired" }),
      Payment.aggregate([
        { $match: { status: "verified" } },
        { $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } },
      ]),
      Payment.countDocuments({ status: { $in: ["created", "pending"] } }),
      User.find({ role: "member" }).sort({ createdAt: -1 }).limit(5).select("fullName email accountStatus createdAt").lean(),
      Notice.find().sort({ createdAt: -1 }).limit(5).select("title category status publishedAt createdAt").lean(),
      Event.find({ status: "published", eventDate: { $gte: new Date() } }).sort({ eventDate: 1 }).limit(5).lean(),
    ]);

    const revenueStats = verifiedRevenueAgg[0] || { total: 0, count: 0 };

    return res.status(200).json({
      success: true,
      message: "Admin overview metrics retrieved",
      data: {
        stats: {
          totalMembers,
          activeMemberships,
          pendingApplications,
          expiredMemberships,
          totalPaymentsAmount: revenueStats.total,
          totalPaymentsCount: revenueStats.count,
          pendingPayments,
        },
        latestRegistrations,
        recentNotices,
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

export { getAdminOverview, getSiteSettings, updateSiteSettings, getAuditLogs };
