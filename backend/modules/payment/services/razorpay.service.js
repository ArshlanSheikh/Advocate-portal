import Razorpay from "razorpay";
import rzpUtils from "razorpay/dist/utils/razorpay-utils.js";

const buildConfigError = (message) => {
  const err = new Error(message);
  err.status = 500;
  err.errorCode = "RAZORPAY_CONFIG_ERROR";
  return err;
};

const isInvalidSecretValue = (val) => {
  const lower = String(val || "").trim().toLowerCase();
  return (
    !lower ||
    lower.includes("placeholder") ||
    lower.includes("demo_key") ||
    lower.includes("demo_secret") ||
    lower === "rzp_test_webhook_secret"
  );
};

export const validateRazorpayWebhookSecret = () => {
  const webhookSecret = String(process.env.RAZORPAY_WEBHOOK_SECRET || "").trim();
  if (isInvalidSecretValue(webhookSecret)) {
    throw buildConfigError("RAZORPAY_WEBHOOK_SECRET is missing or uses a placeholder/demo value.");
  }
  return webhookSecret;
};

export const validateRazorpayConfig = ({
  nodeEnv = process.env.NODE_ENV,
  requireWebhookSecret = String(nodeEnv || "").trim().toLowerCase() === "production",
} = {}) => {
  const keyId = String(process.env.RAZORPAY_KEY_ID || "").trim();
  const keySecret = String(process.env.RAZORPAY_KEY_SECRET || "").trim();

  if (isInvalidSecretValue(keyId)) {
    throw buildConfigError("RAZORPAY_KEY_ID is missing or uses a placeholder/demo value.");
  }
  if (isInvalidSecretValue(keySecret)) {
    throw buildConfigError("RAZORPAY_KEY_SECRET is missing or uses a placeholder/demo value.");
  }

  if (String(nodeEnv || "").trim().toLowerCase() === "production") {
    if (keyId.startsWith("rzp_test_")) {
      throw buildConfigError("Razorpay test Key IDs (rzp_test_*) are not permitted in production.");
    }
    if (!keyId.startsWith("rzp_live_")) {
      throw buildConfigError("Production requires a valid Live Razorpay Key ID (rzp_live_*).");
    }
  }

  const webhookSecret = requireWebhookSecret
    ? validateRazorpayWebhookSecret()
    : String(process.env.RAZORPAY_WEBHOOK_SECRET || "").trim();

  return { keyId, keySecret, webhookSecret };
};

let testClientOverride = null;

/**
 * Automated-test-only gateway double hook.
 * Rejected outside NODE_ENV=test so mocks can never activate in live/dev runtime.
 */
export const __setRazorpayClientForTest = (client) => {
  if (process.env.NODE_ENV !== "test") {
    throw new Error("Mock Razorpay client is strictly restricted to NODE_ENV=test");
  }
  testClientOverride = client || null;
};

const createClient = () => {
  const { keyId, keySecret } = validateRazorpayConfig();
  if (process.env.NODE_ENV === "test" && testClientOverride) {
    return testClientOverride;
  }
  return new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
};

export const createOrder = async ({ amount, currency = "INR", receipt, notes = {} }) => {
  const { keyId } = validateRazorpayConfig();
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
  };
};

export const fetchOrderPayments = async (providerOrderId) => {
  if (!providerOrderId) {
    return [];
  }
  const client = createClient();
  const res = await client.orders.fetchPayments(String(providerOrderId));
  return Array.isArray(res?.items) ? res.items : [];
};

export const getCheckoutConfigForOrder = (payment) => {
  const { keyId } = validateRazorpayConfig();
  const orderId = payment?.providerOrderId;
  if (!orderId) {
    const err = new Error("Payment order ID is missing for Razorpay Checkout.");
    err.status = 400;
    err.errorCode = "MISSING_PROVIDER_ORDER_ID";
    throw err;
  }

  return {
    provider: "RAZORPAY",
    providerOrderId: orderId,
    amount: payment.amount,
    currency: payment.currency || "INR",
    keyId,
  };
};

export const verifyPaymentSignature = ({ orderId, paymentId, signature }) => {
  const { keySecret } = validateRazorpayConfig();
  if (!orderId || !paymentId || !signature) return false;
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
  const webhookSecret = validateRazorpayWebhookSecret();
  if (!rawBody || !signature) return false;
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

  const client = createClient();
  const refund = await client.payments.refund(providerPaymentId, {
    amount: refundAmount,
    notes,
  });

  return {
    providerRefundId: refund.id,
    status: refund.status === "failed" ? "FAILED" : "PROCESSED",
  };
};
