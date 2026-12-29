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
import { AuditLog } from "../modules/users/admin/admin.model.js";
import { Payment, Refund, paymentService } from "../modules/payment/index.js";
import { UserMembership, membershipPaymentService } from "../modules/membership/index.js";
import { defaultRateLimitStore } from "../middleware/rateLimit.store.js";

let mongoServer;
let advocate1Token;
let advocate1Id;
let advocate1User;
let advocate2Id;
let adminToken;
let adminId;
let adv1EnrollmentId;
let membershipOnlinePaymentId;
let cashPaymentId;

describe("Read-Only Admin Payment Management Dashboard Suite", () => {
  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
    await seedDatabase();

    const [adv1, adv2, admin] = await Promise.all([
      User.findOne({ email: "rp.verma@districtbarassociation.org" }),
      User.findOne({ email: "m.deshmukh@districtbarassociation.org" }),
      User.findOne({ email: "admin@districtbarassociation.org" }),
    ]);

    advocate1User = adv1;
    advocate1Id = adv1._id.toString();
    advocate2Id = adv2._id.toString();
    adminId = admin._id.toString();

    const [login1, loginAdmin] = await Promise.all([
      request(app).post("/api/v1/auth/login").send({ email: adv1.email, password: "Member@12345" }),
      request(app).post("/api/v1/auth/admin/login").send({ email: admin.email, password: "Admin@12345" }),
    ]);

    advocate1Token = login1.body.data.accessToken;
    adminToken = loginAdmin.body.data.accessToken;
    membershipPaymentService.registerMembershipPaymentCallback();
  });

  after(async () => {
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  });

  it("Enforces strict RBAC and handles empty payment dataset gracefully", async () => {
    defaultRateLimitStore.clear();

    const unauth = await request(app).get("/api/v1/admin/payments/overview");
    assert.equal(unauth.status, 401);

    const memberBlock = await Promise.all([
      request(app).get("/api/v1/admin/payments/overview").set("Authorization", `Bearer ${advocate1Token}`),
      request(app).get("/api/v1/admin/payments/analytics").set("Authorization", `Bearer ${advocate1Token}`),
      request(app).get("/api/v1/admin/payments").set("Authorization", `Bearer ${advocate1Token}`),
      request(app).get("/api/v1/admin/payments/export").set("Authorization", `Bearer ${advocate1Token}`),
    ]);
    for (const r of memberBlock) assert.equal(r.status, 403);

    const [emptyOv, emptyAn, emptyList] = await Promise.all([
      request(app).get("/api/v1/admin/payments/overview").set("Authorization", `Bearer ${adminToken}`),
      request(app).get("/api/v1/admin/payments/analytics").set("Authorization", `Bearer ${adminToken}`),
      request(app).get("/api/v1/admin/payments").set("Authorization", `Bearer ${adminToken}`),
    ]);

    assert.equal(emptyOv.status, 200);
    assert.equal(emptyOv.body.data.overview.grossCollection, 0);
    assert.equal(emptyOv.body.data.overview.netCollection, 0);
    assert.equal(emptyOv.body.data.overview.totalTransactions, 0);

    assert.equal(emptyAn.status, 200);
    assert.deepEqual(emptyAn.body.data.trend, []);
    assert.equal(emptyAn.body.data.byMethod.length, 5);

    assert.equal(emptyList.status, 200);
    assert.deepEqual(emptyList.body.data.payments, []);
    assert.equal(emptyList.body.data.pagination.totalRecords, 0);
  });

  it("Validates invalid filter parameters and malformed payment IDs cleanly", async () => {
    defaultRateLimitStore.clear();

    const [badTimeline, badMethod, badService, badStatus, badUserId, badRange, badId, missingId] =
      await Promise.all([
        request(app).get("/api/v1/admin/payments/overview?timeline=quarter").set("Authorization", `Bearer ${adminToken}`),
        request(app).get("/api/v1/admin/payments?paymentMethod=CRYPTO").set("Authorization", `Bearer ${adminToken}`),
        request(app).get("/api/v1/admin/payments?serviceType=UNKNOWN").set("Authorization", `Bearer ${adminToken}`),
        request(app).get("/api/v1/admin/payments?paymentStatus=BOGUS").set("Authorization", `Bearer ${adminToken}`),
        request(app).get("/api/v1/admin/payments?userId=not_an_id").set("Authorization", `Bearer ${adminToken}`),
        request(app).get("/api/v1/admin/payments/overview?timeline=custom&startDate=2026-12-15&endDate=2026-12-01").set("Authorization", `Bearer ${adminToken}`),
        request(app).get("/api/v1/admin/payments/bad_id").set("Authorization", `Bearer ${adminToken}`),
        request(app).get(`/api/v1/admin/payments/${new mongoose.Types.ObjectId()}`).set("Authorization", `Bearer ${adminToken}`),
      ]);

    assert.equal(badTimeline.status, 400);
    assert.equal(badMethod.status, 400);
    assert.equal(badService.status, 400);
    assert.equal(badStatus.status, 400);
    assert.equal(badUserId.status, 400);
    assert.equal(badRange.status, 400);
    assert.equal(badId.status, 400);
    assert.equal(missingId.status, 404);
  });

  it("Accurately computes overview stats, analytics, search, combined filters, pagination, details, CSV export, and performs ZERO DB writes", async () => {
    defaultRateLimitStore.clear();

    // Create a Membership plan and enroll advocates for realistic service detail checks
    const planRes = await request(app)
      .post("/api/v1/memberships/admin")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Admin Ledger Test Plan 2027",
        applicableRoles: ["ADVOCATE"],
        startDate: "2027-01-01",
        endDate: "2027-06-30",
        monthlyFee: 50000, // INR 500
      });
    assert.equal(planRes.status, 201);

    const umDoc = await UserMembership.findOne({
      membershipId: planRes.body.data.plan._id,
      userId: advocate1Id,
    });
    adv1EnrollmentId = umDoc._id.toString();

    // 1) Online MEMBERSHIP payment SUCCESS via normal flow (2 months = 100000 paise)
    const payOrder = await request(app)
      .post(`/api/v1/memberships/${adv1EnrollmentId}/pay`)
      .set("Authorization", `Bearer ${advocate1Token}`)
      .send({ monthsCount: 2 });
    assert.equal(payOrder.status, 201);
    membershipOnlinePaymentId = payOrder.body.data.payment._id;
    const helper = payOrder.body.data.order.sandboxHelper;

    const verifyOnline = await request(app)
      .post("/api/v1/payments/verify")
      .set("Authorization", `Bearer ${advocate1Token}`)
      .send({
        paymentId: membershipOnlinePaymentId,
        providerOrderId: helper.providerOrderId,
        providerPaymentId: helper.providerPaymentId,
        providerSignature: helper.providerSignature,
      });
    assert.equal(verifyOnline.status, 200);

    // 2) Offline CASH DONATION payment (70000 paise) partially refunded (20000 paise)
    const cashDonation = await request(app)
      .post("/api/v1/payments/offline")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        userId: advocate1Id,
        amount: 70000,
        serviceType: "DONATION",
        serviceReferenceId: "DON-2026-09",
        paymentMethod: "CASH",
        receivedAt: "2026-12-10T10:00:00.000Z",
        remarks: "Bar Library Fund",
      });
    assert.equal(cashDonation.status, 201);
    cashPaymentId = cashDonation.body.data.payment._id;

    const partRefund = await request(app)
      .post(`/api/v1/payments/${cashPaymentId}/refunds`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        refundAmount: 20000,
        reason: "Excess amount adjusted",
        refundMethod: "CASH",
        referenceDetails: "VCH-01",
      });
    assert.equal(partRefund.status, 201);

    // 3) Offline BANK_TRANSFER VAKALATNAMA payment (40000 paise) fully refunded
    const bankVakalat = await request(app)
      .post("/api/v1/payments/offline")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        userId: advocate2Id,
        amount: 40000,
        serviceType: "VAKALATNAMA",
        serviceReferenceId: "VAK-881",
        paymentMethod: "BANK_TRANSFER",
        transactionReference: "UTR-BANK-771",
        receivedAt: "2026-11-15T10:00:00.000Z",
      });
    assert.equal(bankVakalat.status, 201);
    const fullRefund = await request(app)
      .post(`/api/v1/payments/${bankVakalat.body.data.payment._id}/refunds`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        refundAmount: 40000,
        reason: "Duplicate NEFT",
        refundMethod: "BANK_TRANSFER",
        referenceDetails: "NEFT-REV-01",
      });
    assert.equal(fullRefund.status, 201);

    // 4) PENDING, FAILED, CANCELLED records (must NOT contribute to gross/net collection)
    const pendingRes = await request(app)
      .post("/api/v1/payments/online")
      .set("Authorization", `Bearer ${advocate1Token}`)
      .send({ amount: 30000, serviceType: "DONATION", serviceReferenceId: "DON-PEND" });
    assert.equal(pendingRes.status, 201);

    const cancelableRes = await request(app)
      .post("/api/v1/payments/online")
      .set("Authorization", `Bearer ${advocate1Token}`)
      .send({ amount: 25000, serviceType: "OTHER", serviceReferenceId: "OTH-CANC" });
    assert.equal(cancelableRes.status, 201);
    await request(app)
      .post(`/api/v1/payments/${cancelableRes.body.data.payment._id}/cancel`)
      .set("Authorization", `Bearer ${advocate1Token}`);

    const failCandidateRes = await request(app)
      .post("/api/v1/payments/online")
      .set("Authorization", `Bearer ${advocate1Token}`)
      .send({ amount: 15000, serviceType: "OTHER", serviceReferenceId: "OTH-FAIL" });
    assert.equal(failCandidateRes.status, 201);
    await Payment.updateOne(
      { _id: failCandidateRes.body.data.payment._id },
      { $set: { paymentStatus: "FAILED" } }
    );

    // Snapshot DB state BEFORE calling any read-only Admin Payment endpoint
    const snapshotDbState = async () => ({
      payments: await Payment.find({}).sort({ _id: 1 }).lean(),
      refunds: await Refund.find({}).sort({ _id: 1 }).lean(),
      userMemberships: await UserMembership.find({}).sort({ _id: 1 }).lean(),
      users: await User.find({}).sort({ _id: 1 }).lean(),
      auditLogs: await AuditLog.find({}).sort({ _id: 1 }).lean(),
    });
    const beforeSnapshot = await snapshotDbState();

    // Verify Overview Statistics across All Time:
    // Collected = 100000 (Online SUCCESS) + 70000 (Cash PARTIAL) + 40000 (Bank REFUNDED) = 210000
    // Refunds = 20000 + 40000 = 60000 -> Net = 150000
    const ovRes = await request(app)
      .get("/api/v1/admin/payments/overview?timeline=all_time")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(ovRes.status, 200);
    const ov = ovRes.body.data.overview;
    assert.equal(ov.grossCollection, 210000);
    assert.equal(ov.totalTransactions, 3);
    assert.equal(ov.onlineCollection, 100000);
    assert.equal(ov.onlineTransactions, 1);
    assert.equal(ov.offlineCollection, 110000);
    assert.equal(ov.offlineTransactions, 2);
    assert.equal(ov.pendingCount, 1);
    assert.equal(ov.pendingAmount, 30000);
    assert.equal(ov.failedCount, 1);
    assert.equal(ov.cancelledCount, 1);
    assert.equal(ov.totalRefunds, 60000);
    assert.equal(ov.netCollection, 150000);

    // Verify Analytics breakdown
    const anRes = await request(app)
      .get("/api/v1/admin/payments/analytics?timeline=all_time")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(anRes.status, 200);
    const an = anRes.body.data;
    assert.equal(an.granularity, "monthly");
    assert.ok(an.trend.length >= 1);
    const cashBucket = an.byMethod.find((m) => m.method === "CASH");
    assert.equal(cashBucket.grossAmount, 70000);
    assert.equal(cashBucket.netAmount, 50000);
    const chequeBucket = an.byMethod.find((m) => m.method === "CHEQUE");
    assert.equal(chequeBucket.grossAmount, 0);
    const donBucket = an.byService.find((s) => s.serviceType === "DONATION");
    assert.equal(donBucket.grossAmount, 70000);

    // Verify Combined Filters: Online + Membership + Success + Advocate 1 + today
    const comboRes = await request(app)
      .get(`/api/v1/admin/payments?timeline=today&paymentMethod=ONLINE&serviceType=MEMBERSHIP&paymentStatus=SUCCESS&userId=${advocate1Id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(comboRes.status, 200);
    assert.equal(comboRes.body.data.payments.length, 1);
    assert.equal(comboRes.body.data.payments[0]._id, membershipOnlinePaymentId);

    // Verify Date Filter Isolation:
    // - 2026-12-10 returns ONLY the Dec 10 Cash Donation (70000 gross, 20000 refunded -> 50000 net)
    // - November 2026 returns ONLY the Nov 15 Bank Vakalatnama (40000 gross, 40000 refunded -> 0 net)
    const [dec10Res, novRes] = await Promise.all([
      request(app)
        .get("/api/v1/admin/payments/overview?timeline=custom&startDate=2026-12-10&endDate=2026-12-10")
        .set("Authorization", `Bearer ${adminToken}`),
      request(app)
        .get("/api/v1/admin/payments/overview?timeline=custom&startDate=2026-11-01&endDate=2026-11-30")
        .set("Authorization", `Bearer ${adminToken}`),
    ]);
    assert.equal(dec10Res.status, 200);
    assert.equal(dec10Res.body.data.overview.grossCollection, 70000);
    assert.equal(dec10Res.body.data.overview.totalRefunds, 20000);
    assert.equal(dec10Res.body.data.overview.netCollection, 50000);

    assert.equal(novRes.status, 200);
    assert.equal(novRes.body.data.overview.grossCollection, 40000);
    assert.equal(novRes.body.data.overview.totalRefunds, 40000);
    assert.equal(novRes.body.data.overview.netCollection, 0);

    // Verify Server-Side Search across Bank Ref, User Name, Email, Receipt, and Payment ID
    const [byRef, byEmail, byId] = await Promise.all([
      request(app).get("/api/v1/admin/payments?search=UTR-BANK-771").set("Authorization", `Bearer ${adminToken}`),
      request(app).get(`/api/v1/admin/payments?search=${encodeURIComponent(advocate1User.email)}`).set("Authorization", `Bearer ${adminToken}`),
      request(app).get(`/api/v1/admin/payments?search=${cashPaymentId}`).set("Authorization", `Bearer ${adminToken}`),
    ]);
    assert.equal(byRef.body.data.payments.length, 1);
    assert.equal(byRef.body.data.payments[0].transactionReference, "UTR-BANK-771");
    assert.ok(byEmail.body.data.payments.length >= 4);
    assert.equal(byId.body.data.payments.length, 1);
    assert.equal(byId.body.data.payments[0]._id, cashPaymentId);

    // Verify Pagination (page=1&limit=2 out of 6 total records -> 3 totalPages)
    const [page1, page2] = await Promise.all([
      request(app).get("/api/v1/admin/payments?page=1&limit=2").set("Authorization", `Bearer ${adminToken}`),
      request(app).get("/api/v1/admin/payments?page=2&limit=2").set("Authorization", `Bearer ${adminToken}`),
    ]);
    assert.equal(page1.body.data.payments.length, 2);
    assert.equal(page1.body.data.pagination.totalRecords, 6);
    assert.equal(page1.body.data.pagination.totalPages, 3);
    assert.notEqual(page1.body.data.payments[0]._id, page2.body.data.payments[0]._id);

    // Verify Payment Details endpoint (Online Membership + Offline Donation + Secret Isolation)
    const memDetailRes = await request(app)
      .get(`/api/v1/admin/payments/${membershipOnlinePaymentId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(memDetailRes.status, 200);
    const md = memDetailRes.body.data;
    assert.equal(md.payment._id, membershipOnlinePaymentId);
    assert.equal(md.payment.providerSignature, undefined);
    assert.equal(md.user.passwordHash, undefined);
    assert.equal(md.onlineInfo.providerOrderId, helper.providerOrderId);
    assert.equal(md.serviceInfo.membership.planName, "Admin Ledger Test Plan 2027");
    assert.equal(md.serviceInfo.allocatedInstallments.length, 2);
    assert.ok(md.lifecycleEvents.some((e) => e.event === "PAYMENT_COMPLETED"));

    const cashDetailRes = await request(app)
      .get(`/api/v1/admin/payments/${cashPaymentId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(cashDetailRes.status, 200);
    assert.equal(cashDetailRes.body.data.offlineInfo.paymentMethod, "CASH");
    assert.equal(cashDetailRes.body.data.refunds.length, 1);
    assert.equal(cashDetailRes.body.data.serviceInfo.moduleAvailable, false);
    assert.equal(cashDetailRes.body.data.serviceInfo.serviceReferenceId, "DON-2026-09");

    // Verify CSV Export endpoint
    const csvRes = await request(app)
      .get("/api/v1/admin/payments/export?serviceType=MEMBERSHIP&paymentStatus=SUCCESS")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(csvRes.status, 200);
    assert.match(csvRes.headers["content-type"], /text\/csv/);
    assert.match(csvRes.text, /Transaction ID,Receipt Number/);
    assert.match(csvRes.text, /1000\.00/);

    // CRITICAL READ-ONLY ASSERTION: zero DB modifications occurred
    const afterSnapshot = await snapshotDbState();
    assert.deepEqual(afterSnapshot, beforeSnapshot);
  });
});
