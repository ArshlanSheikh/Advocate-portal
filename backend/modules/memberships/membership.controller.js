import crypto from "crypto";
import { MembershipCategory, MembershipApplication, Membership } from "./membership.model.js";
import Notification from "../notifications/notification.model.js";
import { AuditLog } from "../users/admin/admin.model.js";
import { approveMembershipApplication } from "./membership.service.js";

const getPublicCategories = async (_req, res, next) => {
  try {
    const categories = await MembershipCategory.find({ isActive: true }).sort({ displayOrder: 1 }).lean();
    return res.status(200).json({
      success: true,
      message: "Membership categories retrieved",
      data: { categories },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const getMyMembership = async (req, res, next) => {
  try {
    const [activeMembership, applications] = await Promise.all([
      Membership.findOne({ userId: req.user.id }).populate("categoryId").sort({ createdAt: -1 }).lean(),
      MembershipApplication.find({ userId: req.user.id }).populate("categoryId", "name admissionFee renewalFee").sort({ createdAt: -1 }).lean(),
    ]);

    return res.status(200).json({
      success: true,
      message: "Membership details retrieved",
      data: { activeMembership, applications },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const submitApplication = async (req, res, next) => {
  try {
    const { categoryId, supportingDocumentIds, declarationAccepted, notes } = req.body || {};
    if (!categoryId || !declarationAccepted) {
      return res.status(400).json({
        success: false,
        message: "Membership category and declaration acceptance are required",
        data: null,
        error: ["categoryId", "declarationAccepted"],
      });
    }

    const category = await MembershipCategory.findOne({ _id: categoryId, isActive: true });
    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Membership category not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    const openApp = await MembershipApplication.findOne({
      userId: req.user.id,
      status: { $in: ["submitted", "under_review", "payment_pending"] },
    });
    if (openApp) {
      return res.status(409).json({
        success: false,
        message: "You already have an active membership application under review",
        data: { application: openApp },
        error: "DUPLICATE_APPLICATION",
      });
    }

    const applicationNumber = `APP-${new Date().getFullYear()}-${crypto.randomInt(10000, 99999)}`;
    const application = await MembershipApplication.create({
      userId: req.user.id,
      categoryId: category._id,
      applicationNumber,
      supportingDocumentIds: Array.isArray(supportingDocumentIds) ? supportingDocumentIds : [],
      declarationAccepted: true,
      notes: String(notes || "").trim(),
      status: "submitted",
    });

    return res.status(201).json({
      success: true,
      message: "Membership application submitted",
      data: { application },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const adminGetApplications = async (req, res, next) => {
  try {
    const status = String(req.query.status || "all").trim();
    const filter = status === "all" ? {} : { status };

    const applications = await MembershipApplication.find(filter)
      .populate("userId", "fullName email mobile")
      .populate("categoryId", "name admissionFee renewalFee")
      .populate("supportingDocumentIds")
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return res.status(200).json({
      success: true,
      message: "Membership applications retrieved",
      data: { applications },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const adminReviewApplication = async (req, res, next) => {
  try {
    const { decision, remarks } = req.body || {};
    if (!["approved", "rejected"].includes(decision)) {
      return res.status(400).json({
        success: false,
        message: "decision must be 'approved' or 'rejected'",
        data: null,
        error: ["decision"],
      });
    }

    if (decision === "approved") {
      const result = await approveMembershipApplication({
        applicationId: req.params.id,
        adminId: req.user.id,
        adminRole: req.user.role,
        remarks,
        ipAddress: req.ip || "",
      });

      return res.status(200).json({
        success: true,
        message: "Membership application approved",
        data: result,
        error: null,
      });
    }

    if (!String(remarks || "").trim()) {
      return res.status(400).json({
        success: false,
        message: "Rejection remarks are required",
        data: null,
        error: ["remarks"],
      });
    }

    const application = await MembershipApplication.findById(req.params.id);
    if (!application) {
      return res.status(404).json({
        success: false,
        message: "Membership application not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    application.status = "rejected";
    application.reviewedBy = req.user.id;
    application.reviewedAt = new Date();
    application.reviewRemarks = String(remarks).trim();
    await application.save();

    await Notification.create({
      userId: application.userId,
      title: "Membership Application Rejected",
      message: `Application ${application.applicationNumber} was rejected: ${application.reviewRemarks}`,
      type: "membership",
      relatedEntityType: "membership_applications",
      relatedEntityId: application._id.toString(),
    });

    await AuditLog.create({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: "MEMBERSHIP_APPLICATION_REJECTED",
      targetCollection: "membership_applications",
      targetId: application._id.toString(),
      changesSummary: { remarks: application.reviewRemarks },
      ipAddress: req.ip || "",
    });

    return res.status(200).json({
      success: true,
      message: "Membership application rejected",
      data: { application },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const adminCreateCategory = async (req, res, next) => {
  try {
    const incoming = req.body || {};
    const required = ["name", "admissionFee", "renewalFee"];
    const missing = required.filter((f) => incoming[f] === undefined || incoming[f] === null || incoming[f] === "");
    if (missing.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Required category fields are missing",
        data: null,
        error: missing,
      });
    }

    const slug = String(incoming.slug || incoming.name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");

    const category = await MembershipCategory.create({
      name: String(incoming.name).trim(),
      slug,
      description: String(incoming.description || "").trim(),
      admissionFee: Number(incoming.admissionFee),
      renewalFee: Number(incoming.renewalFee),
      durationMonths: incoming.durationMonths === null || incoming.durationMonths === "" ? null : Number(incoming.durationMonths || 12),
      benefits: Array.isArray(incoming.benefits) ? incoming.benefits : [],
      isActive: incoming.isActive !== undefined ? Boolean(incoming.isActive) : true,
      displayOrder: Number(incoming.displayOrder || 1),
    });

    return res.status(201).json({
      success: true,
      message: "Membership category created",
      data: { category },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const adminUpdateCategory = async (req, res, next) => {
  try {
    const category = await MembershipCategory.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Membership category not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Membership category updated",
      data: { category },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const adminDeleteCategory = async (req, res, next) => {
  try {
    const category = await MembershipCategory.findByIdAndDelete(req.params.id);
    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Membership category not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Membership category deleted",
      data: null,
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

export {
  getPublicCategories,
  getMyMembership,
  submitApplication,
  adminGetApplications,
  adminReviewApplication,
  adminCreateCategory,
  adminUpdateCategory,
  adminDeleteCategory,
};
