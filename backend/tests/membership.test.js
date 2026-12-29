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
import { Payment, paymentService } from "../modules/payment/index.js";
import {
  Membership,
  UserMembership,
  installmentService,
  membershipPaymentService,
} from "../modules/membership/index.js";
import {
  computePlanStatus,
  generateCalendarMonthRange,
  isCalendarMonthBefore,
} from "../modules/membership/utils/membership.helper.js";
import { defaultRateLimitStore } from "../middleware/rateLimit.store.js";

let mongoServer;
let advocate1Token;
let advocate1Id;
let advocate2Token;
let advocate2Id;
let clerkToken;
let clerkId;
let adminToken;
let adminId;
let createdPlanId;
let adv1EnrollmentId;
let adv2EnrollmentId;

const signRazorpayPayment = (orderId, paymentId) =>
  crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

const signWebhookBody = (payloadObj) => {
  const rawBody = JSON.stringify(payloadObj);
  const signature = crypto
    .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest("hex");
  return { rawBody, signature };
};

describe("Independent Membership Module Suite", () => {
  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
    await seedDatabase();

    const [adv1, adv2, clerk, admin] = await Promise.all([
      User.findOne({ email: "rp.verma@districtbarassociation.org" }),
      User.findOne({ email: "m.deshmukh@districtbarassociation.org" }),
      User.findOne({ email: "clerk@districtbarassociation.org" }),
      User.findOne({ email: "admin@districtbarassociation.org" }),
    ]);

    advocate1Id = adv1._id.toString();
    advocate2Id = adv2._id.toString();
    clerkId = clerk._id.toString();
    adminId = admin._id.toString();

    const [login1, login2, loginClerk, loginAdmin] = await Promise.all([
      request(app).post("/api/v1/auth/login").send({ email: adv1.email, password: "Member@12345" }),
      request(app).post("/api/v1/auth/login").send({ email: adv2.email, password: "Member@12345" }),
      request(app).post("/api/v1/auth/login").send({ email: clerk.email, password: "Member@12345" }),
      request(app).post("/api/v1/auth/admin/login").send({ email: admin.email, password: "Admin@12345" }),
    ]);

    advocate1Token = login1.body.data.accessToken;
    advocate2Token = login2.body.data.accessToken;
    clerkToken = loginClerk.body.data.accessToken;
    adminToken = loginAdmin.body.data.accessToken;

    membershipPaymentService.registerMembershipPaymentCallback();
  });

  after(async () => {
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  });

  it("Computes calendar months cleanly across year boundaries, leap years, and day-31 edge cases", () => {
    // Jan 15, 2027 to Nov 14, 2027 -> 11 inclusive calendar months (Jan..Nov 2027)
    const janNov = generateCalendarMonthRange("2027-01-15T00:00:00.000Z", "2027-11-14T23:59:59.999Z");
    assert.equal(janNov.length, 11);
    assert.deepEqual(janNov[0], { year: 2027, month: 1 });
    assert.deepEqual(janNov[10], { year: 2027, month: 11 });

    // Day-31 + leap-year crossing (Dec 31, 2027 -> Mar 31, 2028) -> Dec 2027, Jan 2028, Feb 2028, Mar 2028
    const leapCross = generateCalendarMonthRange("2027-12-31T00:00:00.000Z", "2028-03-31T00:00:00.000Z");
    assert.deepEqual(leapCross, [
      { year: 2027, month: 12 },
      { year: 2028, month: 1 },
      { year: 2028, month: 2 },
      { year: 2028, month: 3 },
    ]);

    // Leap-year single Feb month
    const leapFeb = generateCalendarMonthRange("2028-02-29T00:00:00.000Z", "2028-02-29T23:59:59.999Z");
    assert.deepEqual(leapFeb, [{ year: 2028, month: 2 }]);

    // Past calendar month check
    const refMay1 = new Date("2027-05-01T00:00:00.000Z");
    assert.equal(isCalendarMonthBefore(2027, 4, refMay1), true);
    assert.equal(isCalendarMonthBefore(2027, 5, refMay1), false);
    assert.equal(isCalendarMonthBefore(2027, 6, refMay1), false);

    // Plan status helper
    assert.equal(
      computePlanStatus(
        { startDate: "2027-01-01", endDate: "2027-12-31", manualInactive: true },
        new Date("2027-06-01")
      ),
      "INACTIVE"
    );
    assert.equal(
      computePlanStatus(
        { startDate: "2028-01-01", endDate: "2028-12-31", manualInactive: false },
        new Date("2027-06-01")
      ),
      "UPCOMING"
    );
  });

  it("Validates plan inputs, creates a membership plan, and automatically enrolls eligible users", async () => {
    defaultRateLimitStore.clear();

    // Reject float paise
    const badFeeRes = await request(app)
      .post("/api/v1/memberships/admin")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Invalid Fee Plan",
        applicableRoles: ["ADVOCATE"],
        startDate: "2027-01-15",
        endDate: "2027-11-14",
        monthlyFee: 500.5,
      });
    assert.equal(badFeeRes.status, 400);

    // Reject paymentDeadline earlier than startDate
    const badDeadlineRes = await request(app)
      .post("/api/v1/memberships/admin")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Bad Deadline Plan",
        applicableRoles: ["ADVOCATE"],
        startDate: "2027-03-01",
        endDate: "2027-11-01",
        paymentDeadline: "2027-02-01",
        monthlyFee: 50000,
      });
    assert.equal(badDeadlineRes.status, 400);

    // Create valid 11-month plan for ADVOCATE & CLERK starting next year (all UNPAID initially)
    const createRes = await request(app)
      .post("/api/v1/memberships/admin")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Annual Bar Subscription 2028",
        description: "Official annual subscription for advocates and clerks",
        applicableRoles: ["ADVOCATE", "CLERK"],
        startDate: "2028-01-15",
        endDate: "2028-11-14",
        paymentDeadline: "2028-09-30",
        monthlyFee: 50000, // INR 500
      });

    assert.equal(createRes.status, 201);
    const { plan, enrollmentSummary } = createRes.body.data;
    createdPlanId = plan._id;
    assert.equal(plan.totalMonths, 11);
    assert.equal(plan.totalAmount, 550000);
    assert.ok(enrollmentSummary.enrolledCount >= 3); // adv1, adv2, clerk (at minimum)

    // Adv1 sees their enrollment + 11 chronological installments
    const meRes = await request(app)
      .get("/api/v1/memberships/me")
      .set("Authorization", `Bearer ${advocate1Token}`);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.memberships.length, 1);
    adv1EnrollmentId = meRes.body.data.memberships[0]._id;
    assert.equal(meRes.body.data.memberships[0].totalMonths, 11);
    assert.equal(meRes.body.data.memberships[0].membershipSnapshot.totalAmount, 550000);
    assert.equal(meRes.body.data.memberships[0].remainingAmount, 550000);
    assert.equal(meRes.body.data.memberships[0].unpaidMonths, 11);

    const instRes = await request(app)
      .get(`/api/v1/memberships/me/${adv1EnrollmentId}/installments`)
      .set("Authorization", `Bearer ${advocate1Token}`);
    assert.equal(instRes.status, 200);
    assert.equal(instRes.body.data.installments.length, 11);
    assert.equal(instRes.body.data.installments[0].year, 2028);
    assert.equal(instRes.body.data.installments[0].month, 1);
    assert.equal(instRes.body.data.installments[10].month, 11);

    // Grab adv2 enrollment id
    const me2Res = await request(app)
      .get("/api/v1/memberships/me")
      .set("Authorization", `Bearer ${advocate2Token}`);
    adv2EnrollmentId = me2Res.body.data.memberships[0]._id;
  });

  it("Enforces RBAC and IDOR protections on user and admin membership endpoints", async () => {
    defaultRateLimitStore.clear();

    // User B cannot view User A's membership detail, installments, or initiate payment
    const [otherDetail, otherInst, otherPay] = await Promise.all([
      request(app)
        .get(`/api/v1/memberships/me/${adv1EnrollmentId}`)
        .set("Authorization", `Bearer ${advocate2Token}`),
      request(app)
        .get(`/api/v1/memberships/me/${adv1EnrollmentId}/installments`)
        .set("Authorization", `Bearer ${advocate2Token}`),
      request(app)
        .post(`/api/v1/memberships/${adv1EnrollmentId}/pay`)
        .set("Authorization", `Bearer ${advocate2Token}`)
        .send({ monthsCount: 1 }),
    ]);

    assert.equal(otherDetail.status, 403);
    assert.equal(otherInst.status, 403);
    assert.equal(otherPay.status, 403);

    // Non-admin user cannot hit admin routes
    const [adminDash, adminCreate, adminBlock, adminOffline] = await Promise.all([
      request(app)
        .get("/api/v1/memberships/admin/dashboard")
        .set("Authorization", `Bearer ${advocate1Token}`),
      request(app)
        .post("/api/v1/memberships/admin")
        .set("Authorization", `Bearer ${advocate1Token}`)
        .send({ name: "Hack", applicableRoles: ["ADVOCATE"], startDate: "2028-01-01", endDate: "2028-02-01", monthlyFee: 100 }),
      request(app)
        .patch(`/api/v1/memberships/admin/${adv1EnrollmentId}/block`)
        .set("Authorization", `Bearer ${advocate1Token}`)
        .send({ reason: "Unauthorized" }),
      request(app)
        .post(`/api/v1/memberships/admin/${adv1EnrollmentId}/offline-payment`)
        .set("Authorization", `Bearer ${advocate1Token}`)
        .send({ monthsCount: 1, paymentMethod: "CASH" }),
    ]);

    assert.equal(adminDash.status, 403);
    assert.equal(adminCreate.status, 403);
    assert.equal(adminBlock.status, 403);
    assert.equal(adminOffline.status, 403);
  });

  it("Preserves existing enrollment snapshots on plan edit and auto-enrolls on approval and role change", async () => {
    defaultRateLimitStore.clear();

    // Update plan monthlyFee to 75000 paise -> future enrollments use 75000, existing stay 50000
    const editRes = await request(app)
      .patch(`/api/v1/memberships/admin/${createdPlanId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ monthlyFee: 75000 });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.data.plan.monthlyFee, 75000);
    assert.equal(editRes.body.data.plan.totalAmount, 825000);

    const existingAdv1 = await UserMembership.findById(adv1EnrollmentId);
    assert.equal(existingAdv1.membershipSnapshot.monthlyFee, 50000);
    assert.equal(existingAdv1.membershipSnapshot.totalAmount, 550000);
    assert.equal(existingAdv1.remainingAmount, 550000);

    // Create a PENDING user -> approve via Admin endpoint -> triggers automatic late enrollment from start month
    const pendingUser = await User.create({
      fullName: "Late Approve Advocate",
      email: "late.approve@districtbarassociation.org",
      mobile: "9811100001",
      passwordHash: "$2b$10$abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNO123456",
      requestedRole: "ADVOCATE",
      role: "ADVOCATE",
      accountStatus: "pending_verification",
      applicationStatus: "PENDING",
    });

    // Pending user is NOT enrolled yet
    const beforeApproveCount = await UserMembership.countDocuments({ userId: pendingUser._id });
    assert.equal(beforeApproveCount, 0);

    const approveRes = await request(app)
      .patch(`/api/v1/users/admin/applications/${pendingUser._id}/approve`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "ADVOCATE" });
    assert.equal(approveRes.status, 200);

    const afterApproveEnrollments = await UserMembership.find({ userId: pendingUser._id });
    assert.equal(afterApproveEnrollments.length, 1);
    assert.equal(afterApproveEnrollments[0].membershipSnapshot.monthlyFee, 75000);
    assert.equal(afterApproveEnrollments[0].totalMonths, 11);

    // Active TYPIST changed to CLERK triggers automatic enrollment without duplicates
    const typistUser = await User.create({
      fullName: "Role Switch User",
      email: "roleswitch@districtbarassociation.org",
      mobile: "9811100002",
      passwordHash: "$2b$10$abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNO123456",
      requestedRole: "TYPIST",
      role: "TYPIST",
      accountStatus: "active",
      applicationStatus: "APPROVED",
    });

    const roleChangeRes = await request(app)
      .patch(`/api/v1/users/admin/${typistUser._id}/role`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "CLERK" });
    assert.equal(roleChangeRes.status, 200);

    const roleSwitchEnrollments = await UserMembership.find({ userId: typistUser._id });
    assert.equal(roleSwitchEnrollments.length, 1);

    // Duplicate check on re-running enrollment evaluator
    await request(app)
      .patch(`/api/v1/users/admin/${typistUser._id}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ accountStatus: "active" });
    const afterReEvalCount = await UserMembership.countDocuments({ userId: typistUser._id });
    assert.equal(afterReEvalCount, 1);
  });

  it("Blocks concurrent online payment orders, allocates earliest months on verify, and stays idempotent on duplicate verify/webhook", async () => {
    defaultRateLimitStore.clear();

    // Reject invalid / over-limit monthsCount
    const [floatMonths, overMonths] = await Promise.all([
      request(app)
        .post(`/api/v1/memberships/${adv1EnrollmentId}/pay`)
        .set("Authorization", `Bearer ${advocate1Token}`)
        .send({ monthsCount: 1.5 }),
      request(app)
        .post(`/api/v1/memberships/${adv1EnrollmentId}/pay`)
        .set("Authorization", `Bearer ${advocate1Token}`)
        .send({ monthsCount: 20 }),
    ]);
    assert.equal(floatMonths.status, 400);
    assert.equal(overMonths.status, 400);

    // Create 2-month online order (Jan + Feb 2028 = 100000 paise)
    const payOrderRes = await request(app)
      .post(`/api/v1/memberships/${adv1EnrollmentId}/pay`)
      .set("Authorization", `Bearer ${advocate1Token}`)
      .send({ monthsCount: 2 });
    assert.equal(payOrderRes.status, 201);
    const { payment, order, allocationPreview } = payOrderRes.body.data;
    assert.equal(payment.amount, 100000);
    assert.equal(payment.serviceType, "MEMBERSHIP");
    assert.equal(allocationPreview.length, 2);

    // Concurrent pending order must return 409
    const concurrentRes = await request(app)
      .post(`/api/v1/memberships/${adv1EnrollmentId}/pay`)
      .set("Authorization", `Bearer ${advocate1Token}`)
      .send({ monthsCount: 1 });
    assert.equal(concurrentRes.status, 409);

    // Other user cannot resume Advocate 1's pending order; owner can resume same order cleanly
    const idorResume = await request(app)
      .post(`/api/v1/payments/${payment._id}/resume`)
      .set("Authorization", `Bearer ${advocate2Token}`);
    assert.equal(idorResume.status, 403);

    const ownerResume = await request(app)
      .post(`/api/v1/payments/${payment._id}/resume`)
      .set("Authorization", `Bearer ${advocate1Token}`);
    assert.equal(ownerResume.status, 200);
    assert.equal(ownerResume.body.data.alreadyCompleted, false);
    assert.equal(ownerResume.body.data.order.providerOrderId, order.providerOrderId);
    assert.ok(ownerResume.body.data.order.sandboxHelper?.providerSignature);

    // Cancel pending order -> releases lock -> re-create new order cleanly
    const cancelRes = await request(app)
      .post(`/api/v1/payments/${payment._id}/cancel`)
      .set("Authorization", `Bearer ${advocate1Token}`)
      .send({ reason: "User closed checkout" });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.data.cancelled, true);

    const retryOrderRes = await request(app)
      .post(`/api/v1/memberships/${adv1EnrollmentId}/pay`)
      .set("Authorization", `Bearer ${advocate1Token}`)
      .send({ monthsCount: 2 });
    assert.equal(retryOrderRes.status, 201);
    const retryPayment = retryOrderRes.body.data.payment;
    const retryOrder = retryOrderRes.body.data.order;

    // Verify online payment via central /payments/verify
    const fakeGatewayPaymentId = "pay_membership_001";
    const verifyRes = await request(app)
      .post("/api/v1/payments/verify")
      .set("Authorization", `Bearer ${advocate1Token}`)
      .send({
        providerOrderId: retryOrder.providerOrderId,
        providerPaymentId: fakeGatewayPaymentId,
        providerSignature: signRazorpayPayment(retryOrder.providerOrderId, fakeGatewayPaymentId),
      });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.data.callbackDelivered, true);

    // Check embedded pre-populated installments on UserMembership: Jan & Feb 2028 PAID, Mar 2028 UNPAID
    const um = await UserMembership.findById(adv1EnrollmentId);
    assert.equal(um.totalPaid, 100000);
    assert.equal(um.remainingAmount, 450000);
    assert.equal(um.paidMonths, 2);
    assert.equal(um.unpaidMonths, 9);
    assert.equal(um.installments.length, 11);
    assert.equal(um.installments[0].status, "PAID"); // 2028-01
    assert.equal(um.installments[1].status, "PAID"); // 2028-02
    assert.equal(um.installments[2].status, "UNPAID"); // 2028-03
    assert.equal(um.installments[0].paymentId.toString(), retryPayment._id.toString());

    // Duplicate webhook must NOT double-allocate installments
    const webhookPayload = {
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: fakeGatewayPaymentId,
            order_id: retryOrder.providerOrderId,
            amount: 100000,
          },
        },
      },
    };
    const { rawBody, signature } = signWebhookBody(webhookPayload);
    const webhookRes = await request(app)
      .post("/api/v1/payments/webhook")
      .set("x-razorpay-signature", signature)
      .set("Content-Type", "application/json")
      .send(rawBody);
    assert.equal(webhookRes.status, 200);

    const umAfterWebhook = await UserMembership.findById(adv1EnrollmentId);
    assert.equal(umAfterWebhook.totalPaid, 100000);
    assert.equal(umAfterWebhook.paidMonths, 2);
  });

  it("Handles transient callback failures without losing Payment SUCCESS and completes allocation on retryServiceCallback", async () => {
    defaultRateLimitStore.clear();

    // Create 1-month order for adv2 (Jan 2028 = 50000 paise)
    const payOrderRes = await request(app)
      .post(`/api/v1/memberships/${adv2EnrollmentId}/pay`)
      .set("Authorization", `Bearer ${advocate2Token}`)
      .send({ monthsCount: 1 });
    assert.equal(payOrderRes.status, 201);
    const { payment, order } = payOrderRes.body.data;

    // Force temporary callback failure safely inside try/finally
    paymentService.registerServiceHandler("MEMBERSHIP", async () => {
      throw new Error("Simulated transient allocation outage");
    });

    try {
      const gatewayPayId = "pay_membership_fail_cb";
      const verifyRes = await request(app)
        .post("/api/v1/payments/verify")
        .set("Authorization", `Bearer ${advocate2Token}`)
        .send({
          providerOrderId: order.providerOrderId,
          providerPaymentId: gatewayPayId,
          providerSignature: signRazorpayPayment(order.providerOrderId, gatewayPayId),
        });

      assert.equal(verifyRes.status, 200);
      assert.equal(verifyRes.body.data.payment.paymentStatus, "SUCCESS");
      assert.equal(verifyRes.body.data.callbackDelivered, false);

      // Installment must still be UNPAID before retry
      const umBeforeRetry = await UserMembership.findById(adv2EnrollmentId);
      assert.equal(umBeforeRetry.paidMonths, 0);
    } finally {
      // Restore real Membership handler unconditionally
      paymentService.registerServiceHandler("MEMBERSHIP", async (p) =>
        installmentService.allocatePaymentToInstallments(p)
      );
    }

    const retryRes = await paymentService.retryServiceCallback({
      paymentId: payment._id,
      actorId: adminId,
      actorRole: "ADMIN",
    });
    assert.equal(retryRes.delivered, true);
    assert.equal(retryRes.payment.callbackStatus, "DELIVERED");

    const umAfterRetry = await UserMembership.findById(adv2EnrollmentId);
    assert.equal(umAfterRetry.paidMonths, 1);
    assert.equal(umAfterRetry.totalPaid, 50000);
  });

  it("Records offline CASH and BANK_TRANSFER payments sequentially and reverses whole months on refund", async () => {
    defaultRateLimitStore.clear();

    // Admin records 2-month CASH payment for Adv1 (Mar + Apr 2028)
    const cashRes = await request(app)
      .post(`/api/v1/memberships/admin/${adv1EnrollmentId}/offline-payment`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        monthsCount: 2,
        paymentMethod: "CASH",
        receivedAt: "2028-02-20",
        remarks: "Cash desk receipt #44",
      });
    assert.equal(cashRes.status, 201);
    assert.equal(cashRes.body.data.payment.paymentMethod, "CASH");
    assert.equal(cashRes.body.data.callbackDelivered, true);

    // Admin records 1-month BANK_TRANSFER for Adv1 (May 2028)
    const bankRes = await request(app)
      .post(`/api/v1/memberships/admin/${adv1EnrollmentId}/offline-payment`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        monthsCount: 1,
        paymentMethod: "BANK_TRANSFER",
        transactionReference: "NEFT-BAR-9901",
      });
    assert.equal(bankRes.status, 201);

    const cashPaymentId = cashRes.body.data.payment._id;
    let um = await UserMembership.findById(adv1EnrollmentId);
    assert.equal(um.paidMonths, 5); // Jan, Feb, Mar, Apr, May
    assert.equal(um.totalPaid, 250000);

    // Reject refund amount that is not a whole multiple of monthlyFee (50000)
    const badRefundRes = await request(app)
      .post(`/api/v1/memberships/admin/${adv1EnrollmentId}/refund`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        paymentId: cashPaymentId,
        refundAmount: 30000,
        reason: "Invalid fractional refund",
      });
    assert.equal(badRefundRes.status, 400);

    // Partial whole-month refund of 50000 paise on the 2-month cash payment (reverts Apr 2028 only)
    const partialRefundRes = await request(app)
      .post(`/api/v1/memberships/admin/${adv1EnrollmentId}/refund`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        paymentId: cashPaymentId,
        refundAmount: 50000,
        reason: "Refund 1 duplicate month",
        refundMethod: "CASH",
        referenceDetails: "Cash voucher #R-101",
      });
    assert.equal(partialRefundRes.status, 201);
    assert.equal(partialRefundRes.body.data.payment.paymentStatus, "PARTIALLY_REFUNDED");

    const umAfterPartial = await UserMembership.findById(adv1EnrollmentId).lean();
    const marAfterPartial = umAfterPartial.installments.find((i) => i.year === 2028 && i.month === 3);
    const aprAfterPartial = umAfterPartial.installments.find((i) => i.year === 2028 && i.month === 4);
    assert.equal(marAfterPartial.status, "PAID"); // Mar stays PAID
    assert.equal(aprAfterPartial.status, "UNPAID"); // Apr reverted
    assert.equal(aprAfterPartial.paymentId, null);

    // Refund remaining 50000 -> reverts Mar 2028 and marks Payment REFUNDED
    const fullRefundRes = await request(app)
      .post(`/api/v1/memberships/admin/${adv1EnrollmentId}/refund`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        paymentId: cashPaymentId,
        refundAmount: 50000,
        reason: "Refund remaining month",
        refundMethod: "CASH",
        referenceDetails: "Cash voucher #R-102",
      });
    assert.equal(fullRefundRes.status, 201);
    assert.equal(fullRefundRes.body.data.payment.paymentStatus, "REFUNDED");

    um = await UserMembership.findById(adv1EnrollmentId);
    assert.equal(um.paidMonths, 3); // Jan, Feb, May remain
    assert.equal(um.totalPaid, 150000);
    assert.deepEqual(
      um.installments.filter((i) => i.status === "PAID").map((i) => i.month),
      [1, 2, 5]
    );
  });

  it("Detects overdue calendar months via syncAllOverdueStatuses, deactivates plans cleanly, and enforces block/unblock", async () => {
    defaultRateLimitStore.clear();

    // Block Adv1 membership -> payment rejected with 403 MEMBERSHIP_BLOCKED
    const blockRes = await request(app)
      .patch(`/api/v1/memberships/admin/${adv1EnrollmentId}/block`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ reason: "Pending disciplinary audit" });
    assert.equal(blockRes.status, 200);
    assert.equal(blockRes.body.data.userMembership.status, "BLOCKED");

    const blockedPayRes = await request(app)
      .post(`/api/v1/memberships/${adv1EnrollmentId}/pay`)
      .set("Authorization", `Bearer ${advocate1Token}`)
      .send({ monthsCount: 1 });
    assert.equal(blockedPayRes.status, 403);
    assert.equal(blockedPayRes.body.error, "MEMBERSHIP_BLOCKED");

    // Unblock Adv1 -> status restored
    const unblockRes = await request(app)
      .patch(`/api/v1/memberships/admin/${adv1EnrollmentId}/unblock`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(unblockRes.status, 200);
    assert.equal(unblockRes.body.data.userMembership.isBlocked, false);

    // Deactivate plan -> stops future auto-enrollments while preserving existing historical records
    const deactivateRes = await request(app)
      .patch(`/api/v1/memberships/admin/${createdPlanId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ active: false });
    assert.equal(deactivateRes.status, 200);
    assert.equal(deactivateRes.body.data.plan.status, "INACTIVE");

    const lateInactiveUser = await User.create({
      fullName: "Post Deactivation Advocate",
      email: "post.deact@districtbarassociation.org",
      mobile: "9811100003",
      passwordHash: "$2b$10$abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNO123456",
      requestedRole: "ADVOCATE",
      role: "ADVOCATE",
      accountStatus: "pending_verification",
      applicationStatus: "PENDING",
    });
    await request(app)
      .patch(`/api/v1/users/admin/applications/${lateInactiveUser._id}/approve`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "ADVOCATE" });

    assert.equal(await UserMembership.countDocuments({ userId: lateInactiveUser._id }), 0);

    // Create an ACTIVE plan spanning 2 past calendar months + current + next month (4 months total)
    const now = new Date();
    const startUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 1));
    const endUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 0));
    const formatDateOnly = (d) => d.toISOString().slice(0, 10);

    const pastPlanRes = await request(app)
      .post("/api/v1/memberships/admin")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Rolling Arrears Plan",
        applicableRoles: ["ADVOCATE"],
        startDate: formatDateOnly(startUtc),
        endDate: formatDateOnly(endUtc),
        monthlyFee: 40000,
      });
    assert.equal(pastPlanRes.status, 201);

    await installmentService.syncAllOverdueStatuses();
    const pastUm = await UserMembership.findOne({
      membershipId: pastPlanRes.body.data.plan._id,
      userId: advocate1Id,
    });
    assert.equal(pastUm.status, "OVERDUE");
    assert.equal(pastUm.installments.filter((i) => i.status === "OVERDUE").length, 2);
    assert.equal(await installmentService.hasUserOverdueMembership(advocate1Id), true);

    const overdueListRes = await request(app)
      .get(`/api/v1/memberships/admin/users?status=OVERDUE&membershipId=${pastPlanRes.body.data.plan._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(overdueListRes.status, 200);
    assert.ok(overdueListRes.body.data.enrollments.some((e) => e.userId._id === advocate1Id));

    // Paying all 4 months (including 2 overdue months) clears arrears and transitions to COMPLETED
    const clearRes = await request(app)
      .post(`/api/v1/memberships/admin/${pastUm._id}/offline-payment`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ monthsCount: 4, paymentMethod: "CASH" });
    assert.equal(clearRes.status, 201);

    const completedUm = await UserMembership.findById(pastUm._id);
    assert.equal(completedUm.status, "COMPLETED");
    assert.equal(completedUm.unpaidMonths, 0);
    assert.equal(completedUm.remainingAmount, 0);
  });

  it("Resumes pending payments, expires stale pending orders, and recovers captured gateway payments on cancel and late webhook", async () => {
    defaultRateLimitStore.clear();

    // 1. Stale expired pending order auto-transitions to FAILED on membership detail read and allows fresh order
    const staleOrderRes = await request(app)
      .post(`/api/v1/memberships/${adv2EnrollmentId}/pay`)
      .set("Authorization", `Bearer ${advocate2Token}`)
      .send({ monthsCount: 1 });
    assert.equal(staleOrderRes.status, 201);
    const stalePayId = staleOrderRes.body.data.payment._id;

    await Payment.updateOne(
      { _id: stalePayId },
      { $set: { expiresAt: new Date(Date.now() - 10_000) } }
    );

    const detailAfterExpiry = await request(app)
      .get(`/api/v1/memberships/me/${adv2EnrollmentId}`)
      .set("Authorization", `Bearer ${advocate2Token}`);
    assert.equal(detailAfterExpiry.status, 200);
    const staleDoc = await Payment.findById(stalePayId).lean();
    assert.equal(staleDoc.paymentStatus, "FAILED");

    // Resume of expired order is rejected cleanly with 409
    const freshAfterExpiryRes = await request(app)
      .post(`/api/v1/memberships/${adv2EnrollmentId}/pay`)
      .set("Authorization", `Bearer ${advocate2Token}`)
      .send({ monthsCount: 1 });
    assert.equal(freshAfterExpiryRes.status, 201);
    const activePendingPay = freshAfterExpiryRes.body.data.payment;

    // 2. Resuming active order + completing verification via returned sandboxHelper allocates month
    const resumeRes = await request(app)
      .post(`/api/v1/payments/${activePendingPay._id}/resume`)
      .set("Authorization", `Bearer ${advocate2Token}`);
    assert.equal(resumeRes.status, 200);
    const helper = resumeRes.body.data.order.sandboxHelper;

    const verifyResumed = await request(app)
      .post("/api/v1/payments/verify")
      .set("Authorization", `Bearer ${advocate2Token}`)
      .send({
        paymentId: activePendingPay._id,
        providerOrderId: helper.providerOrderId,
        providerPaymentId: helper.providerPaymentId,
        providerSignature: helper.providerSignature,
      });
    assert.equal(verifyResumed.status, 200);
    assert.equal(verifyResumed.body.data.callbackDelivered, true);

    let adv2Um = await UserMembership.findById(adv2EnrollmentId);
    assert.equal(adv2Um.paidMonths, 2); // month 1 (previous test) + month 2

    // 3. Cancel guard: if gateway already captured payment, cancel recovers SUCCESS instead of cancelling
    const capturedOrderRes = await request(app)
      .post(`/api/v1/memberships/${adv2EnrollmentId}/pay`)
      .set("Authorization", `Bearer ${advocate2Token}`)
      .send({ monthsCount: 1 });
    assert.equal(capturedOrderRes.status, 201);
    const capturedPay = capturedOrderRes.body.data.payment;

    const cancelCapturedOutcome = await paymentService.cancelPendingPayment({
      paymentId: capturedPay._id,
      actorUserId: advocate2Id,
      fetchGatewayPayments: async () => [{ id: "pay_live_recovered_01", status: "captured" }],
    });
    assert.equal(cancelCapturedOutcome.cancelled, false);
    assert.equal(cancelCapturedOutcome.recoveredFromGateway, true);
    assert.equal(cancelCapturedOutcome.payment.paymentStatus, "SUCCESS");

    adv2Um = await UserMembership.findById(adv2EnrollmentId);
    assert.equal(adv2Um.paidMonths, 3);

    // 4. Late webhook after premature CANCELLED still recovers payment & allocates month
    const racedOrderRes = await request(app)
      .post(`/api/v1/memberships/${adv2EnrollmentId}/pay`)
      .set("Authorization", `Bearer ${advocate2Token}`)
      .send({ monthsCount: 1 });
    assert.equal(racedOrderRes.status, 201);
    const racedPay = racedOrderRes.body.data.payment;
    const racedOrder = racedOrderRes.body.data.order;

    await request(app)
      .post(`/api/v1/payments/${racedPay._id}/cancel`)
      .set("Authorization", `Bearer ${advocate2Token}`);

    const webhookPayload = {
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_wh_late_cancel_01",
            order_id: racedOrder.providerOrderId,
            amount: racedPay.amount,
          },
        },
      },
    };
    const { rawBody, signature } = signWebhookBody(webhookPayload);
    const lateWebhookRes = await request(app)
      .post("/api/v1/payments/webhook")
      .set("x-razorpay-signature", signature)
      .set("Content-Type", "application/json")
      .send(rawBody);
    assert.equal(lateWebhookRes.status, 200);
    assert.equal(lateWebhookRes.body.data.payment.paymentStatus, "SUCCESS");
    assert.equal(lateWebhookRes.body.data.callbackDelivered, true);

    adv2Um = await UserMembership.findById(adv2EnrollmentId);
    assert.equal(adv2Um.paidMonths, 4);
  });
});
