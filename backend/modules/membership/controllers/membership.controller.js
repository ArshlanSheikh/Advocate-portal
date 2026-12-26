import * as dashboardService from "../services/membershipDashboard.service.js";
import * as installmentService from "../services/installment.service.js";
import * as membershipPaymentService from "../services/membershipPayment.service.js";
import UserMembership from "../models/userMembership.model.js";
import { buildMembershipError, isValidObjectId } from "../utils/membership.helper.js";

const handleError = (res, err, next) => {
  if (err?.status) {
    return res.status(err.status).json({
      success: false,
      message: err.message,
      data: null,
      error: err.errorCode || "MEMBERSHIP_ERROR",
    });
  }
  return next(err);
};

export const getMyMemberships = async (req, res, next) => {
  try {
    const memberships = await dashboardService.getMyMemberships(req.user.id);
    return res.status(200).json({
      success: true,
      message: "User memberships retrieved",
      data: { memberships },
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const getMyMembershipDetails = async (req, res, next) => {
  try {
    const detail = await dashboardService.getMyMembershipDetail({
      userMembershipId: req.params.id,
      userId: req.user.id,
    });
    return res.status(200).json({
      success: true,
      message: "Membership details retrieved",
      data: detail,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const getMyInstallments = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      throw buildMembershipError(400, "Invalid membership ID", ["id"]);
    }
    const um = await UserMembership.findById(req.params.id).select("userId").lean();
    if (!um) throw buildMembershipError(404, "Membership enrollment not found", "NOT_FOUND");
    if (um.userId.toString() !== req.user.id) {
      throw buildMembershipError(403, "Forbidden installment access", "FORBIDDEN");
    }

    const installments = await installmentService.getInstallmentsForUserMembership({
      userMembershipId: um._id,
    });
    return res.status(200).json({
      success: true,
      message: "Membership installments retrieved",
      data: { installments },
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const getMyMembershipPayments = async (req, res, next) => {
  try {
    const data = await membershipPaymentService.getPaymentsForUserMembership({
      userMembershipId: req.params.id,
      actorUserId: req.user.id,
      requireOwnership: true,
      page: req.query.page,
      limit: req.query.limit,
    });
    return res.status(200).json({
      success: true,
      message: "Membership payment history retrieved",
      data,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};
