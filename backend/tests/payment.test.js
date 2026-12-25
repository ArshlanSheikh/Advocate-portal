import crypto from "crypto";
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = "test_access_secret_key_for_unit_integration_tests";
process.env.JWT_REFRESH_SECRET = "test_refresh_secret_key_for_unit_integration_tests";
process.env.PAYMENT_MODE = "sandbox";
process.env.RAZORPAY_KEY_SECRET = "test_rzp_secret_12345";
process.env.RAZORPAY_WEBHOOK_SECRET = "test_rzp_webhook_secret_12345";

import app from "../app.js";
import connectDB from "../config/db.js";
import { seedDatabase } from "../seed.js";
import User from "../modules/users/user.model.js";
import { Payment, Refund, paymentService } from "../modules/payment/index.js";
import { clearServiceHandlers } from "../modules/payment/utils/payment.helper.js";
import { defaultRateLimitStore } from "../middleware/rateLimit.store.js";

let mongoServer;
let advocate1Token;
let advocate1Id;
let advocate2Token;
let adminToken;
let adminId;

describe("Centralized Payment Module Suite", () => {
  before(async () => {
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
    assert.ok(order.sandboxHelper);

    // Tampered signature fails cleanly & marks FAILED
    const badVerify = await request(app)
      .post("/api/v1/payments/verify")
      .set("Authorization", `Bearer ${advocate1Token}`)
      .send({
        paymentId: payment._id,
        providerOrderId: order.providerOrderId,
        providerPaymentId: order.sandboxHelper.providerPaymentId,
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
        providerOrderId: order.providerOrderId,
        providerPaymentId: order.sandboxHelper.providerPaymentId,
        providerSignature: order.sandboxHelper.providerSignature,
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
        providerOrderId: order.providerOrderId,
        providerPaymentId: order.sandboxHelper.providerPaymentId,
        providerSignature: order.sandboxHelper.providerSignature,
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

    const webhookBody = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: `pay_wh_${crypto.randomBytes(4).toString("hex")}`,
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
    const validSig = crypto
      .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(webhookBody)
      .digest("hex");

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
      providerOrderId: order.providerOrderId,
      providerPaymentId: order.sandboxHelper.providerPaymentId,
      providerSignature: order.sandboxHelper.providerSignature,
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
});
