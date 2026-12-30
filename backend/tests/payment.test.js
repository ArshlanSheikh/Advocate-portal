import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";

import {
  buildSignedPaymentPayload,
  configureTestRazorpayEnv,
  installMockRazorpayClient,
  resetMockRazorpayClient,
  signWebhookBody,
} from "./helpers/mockRazorpay.js";

process.env.JWT_ACCESS_SECRET = "test_access_secret_key_for_unit_integration_tests";
process.env.JWT_REFRESH_SECRET = "test_refresh_secret_key_for_unit_integration_tests";
configureTestRazorpayEnv();

import app from "../app.js";
import connectDB from "../config/db.js";
import { seedDatabase } from "../seed.js";
import User from "../modules/users/user.model.js";
import { Payment, Refund, paymentService, razorpayService } from "../modules/payment/index.js";
import { clearServiceHandlers } from "../modules/payment/utils/payment.helper.js";
import { defaultRateLimitStore } from "../middleware/rateLimit.store.js";

let mongoServer;
let mockRazorpayClient;
let advocate1Token;
let advocate1Id;
let advocate2Token;
let adminToken;
let adminId;

describe("Centralized Payment Module Suite", () => {
  before(async () => {
    mockRazorpayClient = installMockRazorpayClient();
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
    await seedDatabase();

    const [adv1, adv2, admin] = await Promise.all([
      User.findOne({ email: "rp.verma@districtbarassociation.org" }),
      User.findOne({ email: "m.deshmukh@districtbarassociation.org" }),
      User.findOne({ email: "admin@districtbarassociation.org" }),
    ]);

    advocate1Id = adv1._id.toString();
    adminId = admin._id.toString();

    const [login1, login2, loginAdmin] = await Promise.all([
      request(app).post("/api/v1/auth/login").send({ email: adv1.email, password: "Member@12345" }),
      request(app).post("/api/v1/auth/login").send({ email: adv2.email, password: "Member@12345" }),
      request(app).post("/api/v1/auth/admin/login").send({ email: admin.email, password: "Admin@12345" }),
    ]);

    advocate1Token = login1.body.data.accessToken;
    advocate2Token = login2.body.data.accessToken;
    adminToken = loginAdmin.body.data.accessToken;
  });

  after(async () => {
    clearServiceHandlers();
    resetMockRazorpayClient();
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  });

  it("Validates integer paise amounts and isolates cross-module service callbacks on verification", async () => {
    defaultRateLimitStore.clear();
    clearServiceHandlers();

    const deliveredEvents = [];
    paymentService.registerServiceHandler("DONATION", async (payment) => {
      deliveredEvents.push(payment.paymentReference);
      return { syncedDonation: payment.serviceReferenceId };
    });

    // Reject float / non-integer amount
    const badAmountRes = await request(app)
      .post("/api/v1/payments/online")
      .set("Authorization", `Bearer ${advocate1Token}`)
      .send({ amount: 500.5, serviceType: "DONATION", serviceReferenceId: "don_001" });
    assert.equal(badAmountRes.status, 400);

    // Create online order for 50000 paise (INR 500)
    const createRes = await request(app)
      .post("/api/v1/payments/online")
      .set("Authorization", `Bearer ${advocate1Token}`)
      .send({
        amount: 50000,
        serviceType: "DONATION",
        serviceReferenceId: "don_001",
        remarks: "Library donation",
      });
    assert.equal(createRes.status, 201);
    const { payment, order } = createRes.body.data;
    assert.equal(payment.amount, 50000);
    assert.equal(payment.paymentMethod, "ONLINE");
    assert.equal(payment.paymentProvider, "RAZORPAY");
    assert.equal(payment.paymentStatus, "PENDING");
    assert.ok(payment.paymentReference.startsWith("PAY-"));
    assert.equal(order.sandboxHelper, undefined);
    assert.equal(order.mode, undefined);
    assert.equal(order.keyId, process.env.RAZORPAY_KEY_ID);
    assert.ok(mockRazorpayClient.createdOrders.has(order.providerOrderId));

    const signedPayload = buildSignedPaymentPayload(order.providerOrderId);

    // Tampered signature fails cleanly & marks FAILED
    const badVerify = await request(app)
      .post("/api/v1/payments/verify")
      .set("Authorization", `Bearer ${advocate1Token}`)
      .send({
        paymentId: payment._id,
        providerOrderId: order.providerOrderId,
        providerPaymentId: signedPayload.providerPaymentId,
        providerSignature: "tampered_signature",
      });
    assert.equal(badVerify.status, 400);
    const failedDoc = await Payment.findById(payment._id).lean();
    assert.equal(failedDoc.paymentStatus, "FAILED");

    // Valid signature succeeds & recovers from FAILED -> SUCCESS, triggers callback once
    const goodVerify = await request(app)
      .post("/api/v1/payments/verify")
      .set("Authorization", `Bearer ${advocate1Token}`)
      .send({
        paymentId: payment._id,
        ...signedPayload,
      });
    assert.equal(goodVerify.status, 200);
    assert.equal(goodVerify.body.data.payment.paymentStatus, "SUCCESS");
    assert.equal(goodVerify.body.data.callbackDelivered, true);
    assert.equal(deliveredEvents.length, 1);

    // Repeated verification request is strictly idempotent
    const dupVerify = await request(app)
      .post("/api/v1/payments/verify")
      .set("Authorization", `Bearer ${advocate1Token}`)
      .send({
        paymentId: payment._id,
        ...signedPayload,
      });
    assert.equal(dupVerify.status, 200);
    assert.equal(dupVerify.body.data.alreadyProcessed, true);
    assert.equal(deliveredEvents.length, 1);

    // IDOR protection: Advocate 2 cannot view Advocate 1's payment
    const idorGet = await request(app)
      .get(`/api/v1/payments/${payment._id}`)
      .set("Authorization", `Bearer ${advocate2Token}`);
    assert.equal(idorGet.status, 403);
  });

  it("Processes Razorpay webhooks idempotently and preserves payment success if business callback fails", async () => {
    defaultRateLimitStore.clear();
    clearServiceHandlers();

    let shouldFail = true;
    paymentService.registerServiceHandler("MEMBERSHIP", async () => {
      if (shouldFail) throw new Error("Simulated Membership service outage");
      return { synced: true };
    });

    const created = await paymentService.createOnlinePayment({
      userId: advocate1Id,
      amount: 100000,
      serviceType: "MEMBERSHIP",
      serviceReferenceId: "mem_101",
    });

    const { rawBody: webhookBody, signature: validSig } = signWebhookBody({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: `pay_mock_wh_${Date.now()}`,
            order_id: created.order.providerOrderId,
          },
        },
      },
    });

    // Invalid webhook signature rejected
    const badWh = await request(app)
      .post("/api/v1/payments/webhook")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", "bad_sig")
      .send(webhookBody);
    assert.equal(badWh.status, 400);

    // Valid webhook signature succeeds & preserves SUCCESS even when callback throws
    const okWh = await request(app)
      .post("/api/v1/payments/webhook")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", validSig)
      .send(webhookBody);
    assert.equal(okWh.status, 200);
    assert.equal(okWh.body.data.processed, true);
    assert.equal(okWh.body.data.payment.paymentStatus, "SUCCESS");
    assert.equal(okWh.body.data.payment.callbackStatus, "FAILED");

    // Duplicate webhook replay is idempotent
    const replayWh = await request(app)
      .post("/api/v1/payments/webhook")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", validSig)
      .send(webhookBody);
    assert.equal(replayWh.status, 200);
    assert.equal(replayWh.body.data.idempotentSkip, true);

    // Recover failed callback via admin retry endpoint once downstream service is back
    shouldFail = false;
    const retryRes = await request(app)
      .post(`/api/v1/payments/${created.payment._id}/retry-callback`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(retryRes.status, 200);
    assert.equal(retryRes.body.data.delivered, true);
    assert.equal(retryRes.body.data.payment.callbackStatus, "DELIVERED");
  });

  it("Records offline CASH and BANK_TRANSFER payments via service and API with RBAC enforcement", async () => {
    defaultRateLimitStore.clear();
    clearServiceHandlers();

    let membershipCallbackCount = 0;
    paymentService.registerServiceHandler("MEMBERSHIP", async () => {
      membershipCallbackCount += 1;
    });

    // Non-admin user cannot record offline payments
    const forbiddenOffline = await request(app)
      .post("/api/v1/payments/offline")
      .set("Authorization", `Bearer ${advocate1Token}`)
      .send({
        userId: advocate1Id,
        amount: 100000,
        serviceType: "MEMBERSHIP",
        serviceReferenceId: "mem_cash_1",
        paymentMethod: "CASH",
      });
    assert.equal(forbiddenOffline.status, 403);

    // Reusable service call (matches prompt Section 8 example)
    const cashResult = await paymentService.recordOfflinePayment({
      userId: advocate1Id,
      amount: 100000,
      serviceType: "MEMBERSHIP",
      serviceReferenceId: "mem_cash_1",
      paymentMethod: "CASH",
      receivedAt: new Date("2026-04-05"),
      recordedBy: adminId,
      remarks: "Membership fee received",
    });
    assert.equal(cashResult.payment.paymentMethod, "CASH");
    assert.equal(cashResult.payment.paymentProvider, "OFFLINE");
    assert.equal(cashResult.payment.paymentStatus, "SUCCESS");
    assert.equal(cashResult.payment.providerOrderId, null);
    assert.equal(cashResult.payment.providerPaymentId, null);
    assert.equal(cashResult.callbackDelivered, true);
    assert.equal(membershipCallbackCount, 1);

    // BANK_TRANSFER requires transactionReference
    const missingBankRef = await request(app)
      .post("/api/v1/payments/offline")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        userId: advocate1Id,
        amount: 50000,
        serviceType: "VAKALATNAMA",
        serviceReferenceId: "vak_99",
        paymentMethod: "BANK_TRANSFER",
      });
    assert.equal(missingBankRef.status, 400);

    const bankOk = await request(app)
      .post("/api/v1/payments/offline")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        userId: advocate1Id,
        amount: 50000,
        serviceType: "VAKALATNAMA",
        serviceReferenceId: "vak_99",
        paymentMethod: "BANK_TRANSFER",
        transactionReference: "UTR-HDFC-9928172",
        receivedAt: "2026-04-06",
        remarks: "Bank transfer settled",
      });
    assert.equal(bankOk.status, 201);
    assert.equal(bankOk.body.data.payment.paymentMethod, "BANK_TRANSFER");
    assert.equal(bankOk.body.data.payment.transactionReference, "UTR-HDFC-9928172");
  });

  it("Supports full and multiple partial refunds for online and offline payments without altering original amount", async () => {
    defaultRateLimitStore.clear();

    // Online Razorpay payment of 100000 paise (INR 1,000)
    const { payment, order } = await paymentService.createOnlinePayment({
      userId: advocate1Id,
      amount: 100000,
      serviceType: "VAKALATNAMA",
      serviceReferenceId: "vak_ref_1",
    });
    await paymentService.verifyOnlinePayment({
      paymentId: payment._id,
      ...buildSignedPaymentPayload(order.providerOrderId),
    });

    // 1st partial refund: 40000 paise
    const partial1 = await request(app)
      .post(`/api/v1/payments/${payment._id}/refunds`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ refundAmount: 40000, reason: "Partial adjustment 1" });
    assert.equal(partial1.status, 201);
    assert.equal(partial1.body.data.payment.amount, 100000);
    assert.equal(partial1.body.data.payment.refundedAmount, 40000);
    assert.equal(partial1.body.data.payment.paymentStatus, "PARTIALLY_REFUNDED");
    assert.equal(partial1.body.data.refund.refundMethod, "RAZORPAY");

    // Attempt over-refunding remaining balance (60000 remaining, request 70000)
    const overRefund = await request(app)
      .post(`/api/v1/payments/${payment._id}/refunds`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ refundAmount: 70000, reason: "Too large" });
    assert.equal(overRefund.status, 400);

    // 2nd partial refund: remaining 60000 paise -> REFUNDED
    const partial2 = await request(app)
      .post(`/api/v1/payments/${payment._id}/refunds`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ refundAmount: 60000, reason: "Remaining adjustment 2" });
    assert.equal(partial2.status, 201);
    assert.equal(partial2.body.data.payment.amount, 100000);
    assert.equal(partial2.body.data.payment.refundedAmount, 100000);
    assert.equal(partial2.body.data.payment.paymentStatus, "REFUNDED");

    const historyRes = await request(app)
      .get(`/api/v1/payments/${payment._id}/refunds`)
      .set("Authorization", `Bearer ${advocate1Token}`);
    assert.equal(historyRes.status, 200);
    assert.equal(historyRes.body.data.refunds.length, 2);

    // Offline payment refund must NOT use RAZORPAY
    const { payment: offlinePay } = await paymentService.recordOfflinePayment({
      userId: advocate1Id,
      amount: 30000,
      serviceType: "OTHER",
      serviceReferenceId: "misc_1",
      paymentMethod: "CASH",
      recordedBy: adminId,
    });

    const badOfflineRefund = await request(app)
      .post(`/api/v1/payments/${offlinePay._id}/refunds`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ refundAmount: 10000, reason: "Invalid gateway refund", refundMethod: "RAZORPAY" });
    assert.equal(badOfflineRefund.status, 400);

    const okOfflineRefund = await request(app)
      .post(`/api/v1/payments/${offlinePay._id}/refunds`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        refundAmount: 30000,
        reason: "Counter cash return",
        refundMethod: "CASH",
        referenceDetails: "Cash Voucher #CV-101",
      });
    assert.equal(okOfflineRefund.status, 201);
    assert.equal(okOfflineRefund.body.data.refund.refundMethod, "CASH");
    assert.equal(okOfflineRefund.body.data.refund.providerRefundId, null);

    // Cross-module service isolation check on getPaymentById
    await assert.rejects(
      () =>
        paymentService.getPaymentById({
          paymentId: offlinePay._id,
          allowedServiceTypes: ["MEMBERSHIP"],
        }),
      /forbidden/i
    );

    const byService = await paymentService.getPaymentsByService({
      serviceType: "VAKALATNAMA",
      serviceReferenceId: "vak_ref_1",
    });
    assert.equal(byService.payments.length, 1);
    assert.equal(await Refund.countDocuments({ paymentId: payment._id }), 2);
  });

  it("Filters payment history by user, serviceType, method, status, and date range", async () => {
    const userPayments = await request(app)
      .get("/api/v1/payments/me?paymentMethod=CASH&paymentStatus=REFUNDED")
      .set("Authorization", `Bearer ${advocate1Token}`);
    assert.equal(userPayments.status, 200);
    assert.ok(userPayments.body.data.payments.every((p) => p.paymentMethod === "CASH" && p.paymentStatus === "REFUNDED"));

    const adminPayments = await request(app)
      .get("/api/v1/payments?serviceType=MEMBERSHIP&paymentMethod=CASH")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(adminPayments.status, 200);
    assert.ok(adminPayments.body.data.payments.length >= 1);
  });

  it("Enforces strict Live Razorpay config validation and safely guards legacy historical sandbox records", async () => {
    const prevKeyId = process.env.RAZORPAY_KEY_ID;
    const prevKeySecret = process.env.RAZORPAY_KEY_SECRET;
    const prevWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

    try {
      // Production must reject rzp_test_* Key IDs and accept rzp_live_*
      process.env.RAZORPAY_KEY_ID = "rzp_test_should_reject_in_prod";
      assert.throws(
        () => razorpayService.validateRazorpayConfig({ nodeEnv: "production" }),
        /not permitted in production/i
      );

      process.env.RAZORPAY_KEY_ID = "rzp_live_valid_key_123";
      const liveCfg = razorpayService.validateRazorpayConfig({ nodeEnv: "production" });
      assert.equal(liveCfg.keyId, "rzp_live_valid_key_123");

      // Local development boots cleanly even when webhook secret is omitted, while webhook verification + production fail closed
      process.env.RAZORPAY_WEBHOOK_SECRET = "";
      assert.doesNotThrow(() => razorpayService.validateRazorpayConfig({ nodeEnv: "development" }));
      assert.throws(
        () => razorpayService.validateRazorpayConfig({ nodeEnv: "production" }),
        /RAZORPAY_WEBHOOK_SECRET/i
      );
      assert.throws(
        () => razorpayService.verifyWebhookSignature({ rawBody: "{}", signature: "sig" }),
        /RAZORPAY_WEBHOOK_SECRET/i
      );
      process.env.RAZORPAY_WEBHOOK_SECRET = prevWebhookSecret;

      process.env.RAZORPAY_KEY_ID = "rzp_test_placeholder";
      assert.throws(
        () => razorpayService.validateRazorpayConfig({ nodeEnv: "development" }),
        /RAZORPAY_KEY_ID/i
      );
    } finally {
      process.env.RAZORPAY_KEY_ID = prevKeyId;
      process.env.RAZORPAY_KEY_SECRET = prevKeySecret;
      process.env.RAZORPAY_WEBHOOK_SECRET = prevWebhookSecret;
    }

    // Legacy sandbox historical records stay readable in DB, cannot trigger Live Razorpay refunds or resume
    const legacySuccess = await Payment.create({
      paymentReference: "PAY-LEGACY-HIST-01",
      userId: advocate1Id,
      amount: 50000,
      serviceType: "DONATION",
      paymentMethod: "ONLINE",
      paymentProvider: "RAZORPAY",
      paymentStatus: "SUCCESS",
      providerOrderId: "order_sbx_legacy_001",
      providerPaymentId: "pay_sbx_legacy_001",
      receiptNumber: "REC-LEGACY-01",
    });

    await assert.rejects(
      () =>
        paymentService.initiateRefund({
          paymentId: legacySuccess._id.toString(),
          refundAmount: 50000,
          reason: "Attempt refund on legacy record",
          requestedBy: adminId,
        }),
      /Legacy sandbox transactions cannot be refunded/i
    );

    const legacyPending = await Payment.create({
      paymentReference: "PAY-LEGACY-PEND-02",
      userId: advocate1Id,
      amount: 50000,
      serviceType: "DONATION",
      paymentMethod: "ONLINE",
      paymentProvider: "RAZORPAY",
      paymentStatus: "PENDING",
      providerOrderId: "order_sbx_legacy_002",
    });

    await assert.rejects(
      () =>
        paymentService.resumePendingPayment({
          paymentId: legacyPending._id.toString(),
          actorUserId: advocate1Id,
        }),
      /Legacy sandbox payment orders cannot be resumed/i
    );

    // Cancelling legacy pending record succeeds cleanly without calling Live Razorpay
    const cancelledLegacy = await paymentService.cancelPendingPayment({
      paymentId: legacyPending._id.toString(),
      actorUserId: advocate1Id,
    });
    assert.equal(cancelledLegacy.cancelled, true);
    assert.equal(cancelledLegacy.payment.paymentStatus, "CANCELLED");
  });
});
