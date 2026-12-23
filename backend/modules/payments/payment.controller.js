import crypto from "crypto";
import Payment from "./payment.model.js";
import { MembershipCategory } from "../memberships/membership.model.js";
import { AuditLog } from "../users/admin/admin.model.js";
import { hasPermission } from "../auth/auth.middleware.js";
import {
  computeGatewaySignature,
  verifyGatewaySignature,
  verifyWebhookSignature,
  finalizeVerifiedPayment,
} from "./payment.service.js";

const createOrder = async (req, res, next) => {
  try {
    const { paymentType, categoryId, applicationId } = req.body || {};
    const allowedTypes = ["admission", "renewal", "welfare_cess", "other"];
    if (!allowedTypes.includes(paymentType) || !categoryId) {
      return res.status(400).json({
        success: false,
        message: "Valid paymentType and categoryId are required",
        data: null,
        error: ["paymentType", "categoryId"],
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

    // Authoritative fee computed strictly on backend from DB category
    const baseAmount = paymentType === "renewal" ? category.renewalFee : category.admissionFee;
    const welfareCess = 200;
    const totalAmount = baseAmount + welfareCess;

    const gatewayMode = process.env.PAYMENT_MODE === "razorpay" ? "razorpay" : "sandbox";
    const gatewayOrderId = `order_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;

    const payment = await Payment.create({
      userId: req.user.id,
      categoryId: category._id,
      applicationId: applicationId || null,
      paymentType,
      amount: totalAmount,
      currency: "INR",
      gateway: gatewayMode,
      gatewayOrderId,
      status: "created",
    });

    // In sandbox mode, provide a signed demo helper payload only when PAYMENT_MODE=sandbox
    const sandboxHelper =
      gatewayMode === "sandbox"
        ? (() => {
            const demoPaymentId = `pay_sbx_${crypto.randomBytes(5).toString("hex")}`;
            return {
              gatewayOrderId,
              gatewayPaymentId: demoPaymentId,
              gatewaySignature: computeGatewaySignature(gatewayOrderId, demoPaymentId),
            };
          })()
        : null;

    return res.status(201).json({
      success: true,
      message: "Payment order created",
      data: {
        payment,
        gatewayOrder: {
          orderId: gatewayOrderId,
          amountPaise: totalAmount * 100,
          currency: "INR",
          keyId: process.env.RAZORPAY_KEY_ID || "rzp_test_demo_key",
          mode: gatewayMode,
          sandboxHelper,
        },
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const verifyPayment = async (req, res, next) => {
  try {
    const { paymentId, gatewayOrderId, gatewayPaymentId, gatewaySignature } = req.body || {};
    if (!paymentId || !gatewayOrderId || !gatewayPaymentId || !gatewaySignature) {
      return res.status(400).json({
        success: false,
        message: "Payment verification details are incomplete",
        data: null,
        error: ["paymentId", "gatewayOrderId", "gatewayPaymentId", "gatewaySignature"],
      });
    }

    const payment = await Payment.findById(paymentId);
    if (!payment) {
      return res.status(404).json({
        success: false,
        message: "Payment record not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    if (
      payment.userId.toString() !== req.user.id &&
      !hasPermission(req.user.permissions, "payment:read_all")
    ) {
      return res.status(403).json({
        success: false,
        message: "Forbidden payment verification request",
        data: null,
        error: "FORBIDDEN",
      });
    }

    if (payment.gatewayOrderId !== gatewayOrderId) {
      return res.status(400).json({
        success: false,
        message: "Order reference mismatch",
        data: null,
        error: "ORDER_MISMATCH",
      });
    }

    const isValidSig = verifyGatewaySignature(gatewayOrderId, gatewayPaymentId, gatewaySignature);
    if (!isValidSig) {
      payment.status = "failed";
      await payment.save();
      return res.status(400).json({
        success: false,
        message: "Payment cryptographic signature verification failed",
        data: null,
        error: "INVALID_SIGNATURE",
      });
    }

    const verified = await finalizeVerifiedPayment({
      payment,
      gatewayPaymentId,
      gatewaySignature,
    });

    return res.status(200).json({
      success: true,
      message: "Payment verified successfully",
      data: { payment: verified },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const handleWebhook = async (req, res, next) => {
  try {
    const signature = req.headers["x-razorpay-signature"];
    const rawPayload = JSON.stringify(req.body || {});
    if (!verifyWebhookSignature(rawPayload, signature)) {
      return res.status(400).json({
        success: false,
        message: "Invalid webhook signature",
        data: null,
        error: "INVALID_WEBHOOK_SIGNATURE",
      });
    }

    const entity = req.body?.payload?.payment?.entity;
    if (entity?.order_id && entity?.id) {
      const payment = await Payment.findOne({ gatewayOrderId: entity.order_id });
      if (payment) {
        await finalizeVerifiedPayment({
          payment,
          gatewayPaymentId: entity.id,
          gatewaySignature: String(signature),
        });
      }
    }

    return res.status(200).json({
      success: true,
      message: "Webhook processed",
      data: null,
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const getMyPayments = async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));

    const [payments, total] = await Promise.all([
      Payment.find({ userId: req.user.id })
        .populate("categoryId", "name")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Payment.countDocuments({ userId: req.user.id }),
    ]);

    return res.status(200).json({
      success: true,
      message: "Payment history retrieved",
      data: { payments, total, page, totalPages: Math.ceil(total / limit) || 1 },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const getPaymentReceipt = async (req, res, next) => {
  try {
    const payment = await Payment.findById(req.params.id)
      .populate("userId", "fullName email mobile")
      .populate("categoryId", "name")
      .lean();

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: "Payment record not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    const isOwner = payment.userId?._id?.toString() === req.user.id;
    const isAdmin = hasPermission(req.user.permissions, "payment:read_all");
    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: "Cannot access another member's receipt",
        data: null,
        error: "FORBIDDEN",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Payment receipt retrieved",
      data: { receipt: payment },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const adminGetAllPayments = async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 15));
    const status = String(req.query.status || "all").trim();
    const search = String(req.query.search || "").trim();

    const filter = {};
    if (status !== "all") filter.status = status;
    if (search) {
      filter.$or = [
        { gatewayOrderId: { $regex: search, $options: "i" } },
        { gatewayPaymentId: { $regex: search, $options: "i" } },
        { receiptNumber: { $regex: search, $options: "i" } },
      ];
    }

    const [payments, total] = await Promise.all([
      Payment.find(filter)
        .populate("userId", "fullName email")
        .populate("categoryId", "name")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Payment.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      message: "All payments retrieved",
      data: { payments, total, page, totalPages: Math.ceil(total / limit) || 1 },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const adminVerifyOfflinePayment = async (req, res, next) => {
  try {
    const { referenceNumber, notes } = req.body || {};
    if (!String(referenceNumber || "").trim()) {
      return res.status(400).json({
        success: false,
        message: "Bank/offline reference number is required",
        data: null,
        error: ["referenceNumber"],
      });
    }

    const payment = await Payment.findById(req.params.id);
    if (!payment) {
      return res.status(404).json({
        success: false,
        message: "Payment not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    payment.gateway = "offline_bank";
    payment.notes = String(notes || "").trim();
    const updated = await finalizeVerifiedPayment({
      payment,
      gatewayPaymentId: String(referenceNumber).trim(),
      verifiedBy: req.user.id,
    });

    await AuditLog.create({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: "PAYMENT_OFFLINE_VERIFIED",
      targetCollection: "payments",
      targetId: payment._id.toString(),
      changesSummary: { referenceNumber, amount: payment.amount },
      ipAddress: req.ip || "",
    });

    return res.status(200).json({
      success: true,
      message: "Offline payment verified",
      data: { payment: updated },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const adminRefundPayment = async (req, res, next) => {
  try {
    const { amount, reason, referenceId } = req.body || {};
    const payment = await Payment.findById(req.params.id);
    if (!payment) {
      return res.status(404).json({
        success: false,
        message: "Payment record not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    if (payment.status !== "verified") {
      return res.status(400).json({
        success: false,
        message: "Only verified payments can be refunded or adjusted",
        data: null,
        error: "INVALID_PAYMENT_STATE",
      });
    }

    const refundAmount = Number(amount || payment.amount);
    if (refundAmount <= 0 || refundAmount > payment.amount || !String(reason || "").trim()) {
      return res.status(400).json({
        success: false,
        message: "Valid refund amount and reason are required",
        data: null,
        error: ["amount", "reason"],
      });
    }

    payment.status = "refunded";
    payment.refund = {
      amount: refundAmount,
      reason: String(reason).trim(),
      referenceId: String(referenceId || `REF-${Date.now()}`).trim(),
      refundedAt: new Date(),
      processedBy: req.user.id,
    };
    await payment.save();

    await AuditLog.create({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: "PAYMENT_REFUNDED",
      targetCollection: "payments",
      targetId: payment._id.toString(),
      changesSummary: payment.refund,
      ipAddress: req.ip || "",
    });

    return res.status(200).json({
      success: true,
      message: "Refund recorded successfully",
      data: { payment },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

export {
  createOrder,
  verifyPayment,
  handleWebhook,
  getMyPayments,
  getPaymentReceipt,
  adminGetAllPayments,
  adminVerifyOfflinePayment,
  adminRefundPayment,
};
