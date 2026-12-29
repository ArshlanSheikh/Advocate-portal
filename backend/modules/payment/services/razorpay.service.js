import crypto from "crypto";
import Razorpay from "razorpay";
import rzpUtils from "razorpay/dist/utils/razorpay-utils.js";

const getRazorpayConfig = () => ({
  keyId: process.env.RAZORPAY_KEY_ID || "rzp_test_demo_key",
  keySecret: process.env.RAZORPAY_KEY_SECRET || "rzp_test_demo_secret",
  webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || "rzp_test_webhook_secret",
});

export const isLiveRazorpayConfigured = () => {
  if (process.env.PAYMENT_MODE !== "razorpay") return false;
  const { keyId, keySecret } = getRazorpayConfig();
  return (
    Boolean(keyId && keySecret) &&
    !keyId.includes("placeholder") &&
    !keySecret.includes("placeholder")
  );
};

const createClient = () => {
  const { keyId, keySecret } = getRazorpayConfig();
  return new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
};

export const computeSignatureForTest = (orderId, paymentId) => {
  const { keySecret } = getRazorpayConfig();
  return crypto.createHmac("sha256", keySecret).update(`${orderId}|${paymentId}`).digest("hex");
};

export const createOrder = async ({ amount, currency = "INR", receipt, notes = {} }) => {
  const { keyId } = getRazorpayConfig();

  if (isLiveRazorpayConfigured()) {
    const client = createClient();
    const order = await client.orders.create({
      amount,
      currency,
      receipt: String(receipt).slice(0, 40),
      notes,
    });

    return {
      providerOrderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId,
      mode: "razorpay",
      sandboxHelper: null,
    };
  }

  const providerOrderId = `order_sbx_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  const demoPaymentId = `pay_sbx_${crypto.randomBytes(5).toString("hex")}`;

  return {
    providerOrderId,
    amount,
    currency,
    keyId,
    mode: "sandbox",
    sandboxHelper: {
      providerOrderId,
      providerPaymentId: demoPaymentId,
      providerSignature: computeSignatureForTest(providerOrderId, demoPaymentId),
    },
  };
};

export const fetchOrderPayments = async (providerOrderId) => {
  if (!providerOrderId || String(providerOrderId).startsWith("order_sbx_") || !isLiveRazorpayConfigured()) {
    return [];
  }
  const client = createClient();
  const res = await client.orders.fetchPayments(String(providerOrderId));
  return Array.isArray(res?.items) ? res.items : [];
};

export const getCheckoutConfigForOrder = (payment) => {
  const { keyId } = getRazorpayConfig();
  const orderId = payment?.providerOrderId;
  const isRealOrder = Boolean(orderId) && !String(orderId).startsWith("order_sbx_") && isLiveRazorpayConfigured();

  if (isRealOrder) {
    return {
      provider: "RAZORPAY",
      providerOrderId: orderId,
      amount: payment.amount,
      currency: payment.currency || "INR",
      keyId,
      mode: "razorpay",
      sandboxHelper: null,
    };
  }

  const demoPaymentId = `pay_sbx_${crypto.randomBytes(5).toString("hex")}`;
  return {
    provider: "RAZORPAY",
    providerOrderId: orderId,
    amount: payment.amount,
    currency: payment.currency || "INR",
    keyId,
    mode: "sandbox",
    sandboxHelper: {
      providerOrderId: orderId,
      providerPaymentId: demoPaymentId,
      providerSignature: computeSignatureForTest(orderId, demoPaymentId),
    },
  };
};

export const verifyPaymentSignature = ({ orderId, paymentId, signature }) => {
  if (!orderId || !paymentId || !signature) return false;
  const { keySecret } = getRazorpayConfig();
  try {
    return rzpUtils.validatePaymentVerification(
      { order_id: String(orderId), payment_id: String(paymentId) },
      String(signature),
      keySecret
    );
  } catch {
    return false;
  }
};

export const verifyWebhookSignature = ({ rawBody, signature }) => {
  if (!rawBody || !signature) return false;
  const { webhookSecret } = getRazorpayConfig();
  try {
    return rzpUtils.validateWebhookSignature(String(rawBody), String(signature), webhookSecret);
  } catch {
    return false;
  }
};

export const createRefund = async ({ providerPaymentId, refundAmount, notes = {} }) => {
  if (!providerPaymentId) {
    throw new Error("providerPaymentId is required for Razorpay refund");
  }

  if (!isLiveRazorpayConfigured() || providerPaymentId.startsWith("pay_sbx_") || providerPaymentId.startsWith("pay_wh_")) {
    return {
      providerRefundId: `rfnd_sbx_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`,
      status: "PROCESSED",
      mode: "sandbox",
    };
  }

  const client = createClient();
  const refund = await client.payments.refund(providerPaymentId, {
    amount: refundAmount,
    notes,
  });

  return {
    providerRefundId: refund.id,
    status: refund.status === "failed" ? "FAILED" : "PROCESSED",
    mode: "razorpay",
  };
};
