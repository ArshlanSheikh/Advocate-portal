import crypto from "crypto";
import Payment from "./payment.model.js";
import Notification from "../notifications/notification.model.js";
import { extendOrActivateMembership } from "../memberships/membership.service.js";

export const computeGatewaySignature = (orderId, paymentId, secretOverride) => {
  const secret = secretOverride || process.env.RAZORPAY_KEY_SECRET || "rzp_test_demo_secret";
  return crypto.createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
};

export const verifyGatewaySignature = (orderId, paymentId, providedSignature) => {
  if (!orderId || !paymentId || !providedSignature) return false;
  const expected = computeGatewaySignature(orderId, paymentId);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(String(providedSignature), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

export const verifyWebhookSignature = (rawBodyString, providedSignature) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || "rzp_test_webhook_secret";
  if (!rawBodyString || !providedSignature) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBodyString).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(String(providedSignature), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

export const finalizeVerifiedPayment = async ({ payment, gatewayPaymentId, gatewaySignature, verifiedBy = null }) => {
  if (payment.status === "verified") {
    return payment; // Idempotent guard
  }

  payment.status = "verified";
  payment.gatewayPaymentId = gatewayPaymentId;
  if (gatewaySignature) payment.gatewaySignature = gatewaySignature;
  payment.paidAt = new Date();
  if (!payment.receiptNumber) {
    payment.receiptNumber = `REC-${new Date().getFullYear()}-${crypto.randomInt(100000, 999999)}`;
  }
  if (verifiedBy) payment.verifiedBy = verifiedBy;

  if (payment.paymentType === "renewal" && payment.categoryId) {
    const membership = await extendOrActivateMembership({
      userId: payment.userId,
      categoryId: payment.categoryId,
    });
    if (membership) payment.membershipId = membership._id;
  }

  await payment.save();

  await Notification.create({
    userId: payment.userId,
    title: "Payment Confirmed",
    message: `Payment of INR ${payment.amount.toLocaleString("en-IN")} verified. Receipt: ${payment.receiptNumber}.`,
    type: "payment",
    relatedEntityType: "payments",
    relatedEntityId: payment._id.toString(),
  });

  return payment;
};
