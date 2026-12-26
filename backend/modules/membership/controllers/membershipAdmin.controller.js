import * as membershipService from "../services/membership.service.js";
import * as dashboardService from "../services/membershipDashboard.service.js";

const handleError = (res, err, next) => {
  if (err?.status) {
    return res.status(err.status).json({
      success: false,
      message: err.message,
      data: null,
      error: err.errorCode || "MEMBERSHIP_ADMIN_ERROR",
    });
  }
  return next(err);
};

export const createMembershipPlan = async (req, res, next) => {
  try {
    const result = await membershipService.createMembershipPlan({
      payload: req.body,
      adminId: req.user.id,
      actorRole: req.user.role,
      ipAddress: req.ip || "",
    });

    return res.status(201).json({
      success: true,
      message: `Membership created (${result.enrollmentSummary.enrolledCount} eligible user(s) enrolled)`,
      data: result,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const listMembershipPlans = async (req, res, next) => {
  try {
    const result = await membershipService.listMembershipPlans(req.query);
    return res.status(200).json({
      success: true,
      message: "Membership plans retrieved",
      data: result,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const getMembershipPlanDetail = async (req, res, next) => {
  try {
    const result = await membershipService.getMembershipPlanById(req.params.id);
    return res.status(200).json({
      success: true,
      message: "Membership plan details retrieved",
      data: result,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const updateMembershipPlan = async (req, res, next) => {
  try {
    const result = await membershipService.updateMembershipPlan({
      membershipId: req.params.id,
      payload: req.body,
      adminId: req.user.id,
      actorRole: req.user.role,
      ipAddress: req.ip || "",
    });

    return res.status(200).json({
      success: true,
      message: `Membership plan updated (${result.enrollmentSummary.enrolledCount} newly enrolled user(s))`,
      data: result,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const updateMembershipPlanStatus = async (req, res, next) => {
  try {
    const active = req.body?.active !== undefined ? Boolean(req.body.active) : String(req.body?.status || "").toUpperCase() !== "INACTIVE";
    const result = await membershipService.setMembershipPlanStatus({
      membershipId: req.params.id,
      active,
      adminId: req.user.id,
      actorRole: req.user.role,
      ipAddress: req.ip || "",
    });

    return res.status(200).json({
      success: true,
      message: `Membership plan status set to ${result.plan.status}`,
      data: result,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const getAdminDashboard = async (_req, res, next) => {
  try {
    const stats = await dashboardService.getAdminDashboardStats();
    return res.status(200).json({
      success: true,
      message: "Membership admin dashboard statistics retrieved",
      data: { stats },
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const listEnrolledUsers = async (req, res, next) => {
  try {
    const result = await dashboardService.listEnrolledUserMemberships(req.query);
    return res.status(200).json({
      success: true,
      message: "Enrolled user memberships retrieved",
      data: result,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const getEnrolledUserDetail = async (req, res, next) => {
  try {
    const result = await dashboardService.getAdminUserMembershipDetail(req.params.id);
    return res.status(200).json({
      success: true,
      message: "User membership details retrieved",
      data: result,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const blockUserMembership = async (req, res, next) => {
  try {
    const userMembership = await dashboardService.blockUserMembership({
      userMembershipId: req.params.id,
      reason: req.body?.reason,
      adminId: req.user.id,
      actorRole: req.user.role,
      ipAddress: req.ip || "",
    });
    return res.status(200).json({
      success: true,
      message: "Membership blocked",
      data: { userMembership },
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const unblockUserMembership = async (req, res, next) => {
  try {
    const userMembership = await dashboardService.unblockUserMembership({
      userMembershipId: req.params.id,
      adminId: req.user.id,
      actorRole: req.user.role,
      ipAddress: req.ip || "",
    });
    return res.status(200).json({
      success: true,
      message: "Membership unblocked",
      data: { userMembership },
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};
