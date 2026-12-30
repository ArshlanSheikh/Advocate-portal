import crypto from "crypto";
import { razorpayService } from "../../modules/payment/index.js";

export const configureTestRazorpayEnv = () => {
  process.env.NODE_ENV = "test";
  process.env.RAZORPAY_KEY_ID = "rzp_test_mock_suite_key";
  process.env.RAZORPAY_KEY_SECRET = "test_rzp_secret_12345";
  process.env.RAZORPAY_WEBHOOK_SECRET = "test_rzp_webhook_secret_12345";
};

export const createMockRazorpayClient = () => {
  const createdOrders = new Map();
  const orderPayments = new Map();
  const createdRefunds = [];

  const client = {
    createdOrders,
    orderPayments,
    createdRefunds,
    orders: {
      create: async ({ amount, currency = "INR", receipt, notes = {} }) => {
        const id = `order_mock_${crypto.randomBytes(6).toString("hex")}`;
        const order = { id, amount, currency, receipt, notes, status: "created" };
        createdOrders.set(id, order);
        return order;
      },
      fetchPayments: async (orderId) => ({
        items: orderPayments.get(String(orderId)) || [],
      }),
    },
    payments: {
      refund: async (paymentId, { amount, notes = {} } = {}) => {
        const id = `rfnd_mock_${crypto.randomBytes(6).toString("hex")}`;
        const refund = { id, payment_id: paymentId, amount, notes, status: "processed" };
        createdRefunds.push(refund);
        return refund;
      },
    },
  };

  return client;
};

export const installMockRazorpayClient = () => {
  const client = createMockRazorpayClient();
  razorpayService.__setRazorpayClientForTest(client);
  return client;
};

export const resetMockRazorpayClient = () => {
  razorpayService.__setRazorpayClientForTest(null);
};

export const signRazorpayPayment = (orderId, paymentId) =>
  crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

export const buildSignedPaymentPayload = (orderId, paymentId = `pay_mock_${crypto.randomBytes(5).toString("hex")}`) => ({
  providerOrderId: orderId,
  providerPaymentId: paymentId,
  providerSignature: signRazorpayPayment(orderId, paymentId),
});

export const signWebhookBody = (payloadObj) => {
  const rawBody = JSON.stringify(payloadObj);
  const signature = crypto
    .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest("hex");
  return { rawBody, signature };
};
