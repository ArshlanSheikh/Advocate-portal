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

import app from "../app.js";
import connectDB from "../config/db.js";
import { seedDatabase } from "../seed.js";
import User from "../modules/users/user.model.js";
import { MembershipCategory } from "../modules/memberships/membership.model.js";
import {
  RATE_LIMIT_SETTINGS,
  GLOBAL_RATE_LIMIT,
  RATE_LIMIT_CONFIG,
} from "../config/rateLimit.config.js";
import { defaultRateLimitStore, InMemoryRateLimitStore } from "../middleware/rateLimit.store.js";

let mongoServer;
let memberToken;
let member2Token;
let adminToken;
let ordinaryCategoryId;
let memberPaymentId;
let memberAppId;

describe("Bar Association Management System API & RBAC Suite", () => {
  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
    await seedDatabase();

    const cat = await MembershipCategory.findOne({ slug: "ordinary-member" });
    ordinaryCategoryId = cat._id.toString();
  });

  after(async () => {
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  });

  it("GET /api/v1/health returns standard success envelope", async () => {
    const res = await request(app).get("/api/v1/health");
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.timestamp);
    assert.equal(res.body.error, null);
  });

  it("GET /api/v1/public/homepage returns seeded public content without auth", async () => {
    const res = await request(app).get("/api/v1/public/homepage");
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.committee.president);
    assert.equal(res.body.data.gallery.length, 7);
  });

  it("POST /api/v1/auth/register enforces ADVOCATE even if client passes SUPER_ADMIN", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({
      fullName: "Adv. Test Applicant",
      email: "applicant1@example.com",
      mobile: "9876543210",
      password: "Password@123",
      role: "SUPER_ADMIN",
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.user.role, "ADVOCATE");
    assert.ok(res.body.data.user.permissions.includes("advocate:access"));
    memberToken = res.body.data.accessToken;

    const res2 = await request(app).post("/api/v1/auth/register").send({
      fullName: "Adv. Second Member",
      email: "member2@example.com",
      mobile: "9876500000",
      password: "Password@123",
    });
    assert.equal(res2.status, 201);
    assert.equal(res2.body.data.user.role, "ADVOCATE");
    member2Token = res2.body.data.accessToken;
  });

  it("RBAC blocks unauthenticated and ADVOCATE calls to admin endpoints", async () => {
    const unauth = await request(app).get("/api/v1/admin/overview");
    assert.equal(unauth.status, 401);

    const memberTry = await request(app)
      .get("/api/v1/admin/overview")
      .set("Authorization", `Bearer ${memberToken}`);
    assert.equal(memberTry.status, 403);

    const eventCreateTry = await request(app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ title: "Fake Event", eventDate: "2027-02-01", description: "Fake" });
    assert.equal(eventCreateTry.status, 403);

    const removedNoticesRes = await request(app).get("/api/v1/notices");
    assert.equal(removedNoticesRes.status, 404);

    const removedResourcesRes = await request(app).get("/api/v1/resources");
    assert.equal(removedResourcesRes.status, 404);
  });

  it("POST /api/v1/auth/admin/login rejects ADVOCATE/CLERK and accepts ADMIN & SUPER_ADMIN", async () => {
    const denied = await request(app).post("/api/v1/auth/admin/login").send({
      email: "applicant1@example.com",
      password: "Password@123",
    });
    assert.equal(denied.status, 403);

    const clerkDenied = await request(app).post("/api/v1/auth/admin/login").send({
      email: "clerk@districtbarassociation.org",
      password: "Member@12345",
    });
    assert.equal(clerkDenied.status, 403);

    const adminAllowed = await request(app).post("/api/v1/auth/admin/login").send({
      email: "admin@districtbarassociation.org",
      password: "Admin@12345",
    });
    assert.equal(adminAllowed.status, 200);
    assert.equal(adminAllowed.body.data.user.role, "ADMIN");
    const subAdminToken = adminAllowed.body.data.accessToken;

    const allowed = await request(app).post("/api/v1/auth/admin/login").send({
      email: "superadmin@districtbarassociation.org",
      password: "Admin@12345",
    });
    assert.equal(allowed.status, 200);
    assert.equal(allowed.body.data.user.role, "SUPER_ADMIN");
    assert.deepEqual(allowed.body.data.user.permissions, ["*"]);
    adminToken = allowed.body.data.accessToken;

    // All six roles authenticate via /auth/login
    for (const [email, pass, expectedRole, expectedPerm] of [
      ["clerk@districtbarassociation.org", "Member@12345", "CLERK", "clerk:access"],
      ["typist@districtbarassociation.org", "Member@12345", "TYPIST", "typist:access"],
      ["stampvendor@districtbarassociation.org", "Member@12345", "STAMP_VENDOR", "stamp_vendor:access"],
    ]) {
      const loginRes = await request(app).post("/api/v1/auth/login").send({ email, password: pass });
      assert.equal(loginRes.status, 200);
      assert.equal(loginRes.body.data.user.role, expectedRole);
      assert.ok(loginRes.body.data.user.permissions.includes(expectedPerm));
    }

    // Role modification security rules
    const superAdminDoc = await User.findOne({ role: "SUPER_ADMIN" });
    const adminDoc = await User.findOne({ role: "ADMIN" });
    const memberDoc = await User.findOne({ email: "applicant1@example.com" });

    // 1. Self role modification blocked even for SUPER_ADMIN
    const selfRoleRes = await request(app)
      .patch(`/api/v1/users/${superAdminDoc._id}/role`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "ADMIN" });
    assert.equal(selfRoleRes.status, 403);

    // 2. ADMIN cannot modify SUPER_ADMIN account or escalate roles to ADMIN/SUPER_ADMIN
    const adminTouchSuper = await request(app)
      .patch(`/api/v1/users/${superAdminDoc._id}/role`)
      .set("Authorization", `Bearer ${subAdminToken}`)
      .send({ role: "CLERK" });
    assert.equal(adminTouchSuper.status, 403);

    const adminEscalate = await request(app)
      .patch(`/api/v1/users/${memberDoc._id}/role`)
      .set("Authorization", `Bearer ${subAdminToken}`)
      .send({ role: "ADMIN" });
    assert.equal(adminEscalate.status, 403);

    // 3. ADMIN can manage ADVOCATE/CLERK/TYPIST/STAMP_VENDOR roles
    const adminAssignTypist = await request(app)
      .patch(`/api/v1/users/${memberDoc._id}/role`)
      .set("Authorization", `Bearer ${subAdminToken}`)
      .send({ role: "TYPIST" });
    assert.equal(adminAssignTypist.status, 200);
    assert.equal(adminAssignTypist.body.data.user.role, "TYPIST");

    // Restore memberDoc back to ADVOCATE via SUPER_ADMIN
    const restoreRes = await request(app)
      .patch(`/api/v1/users/${memberDoc._id}/role`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "ADVOCATE" });
    assert.equal(restoreRes.status, 200);
    assert.equal(restoreRes.body.data.user.role, "ADVOCATE");
    assert.ok(adminDoc);
  });

  it("Public directory strips private phone/email when publicVisibility toggles are false", async () => {
    const updateRes = await request(app)
      .put("/api/v1/members/me/profile")
      .set("Authorization", `Bearer ${memberToken}`)
      .send({
        fullName: "Adv. Private Consent Test",
        enrollmentNumber: "MP/9999/2024",
        stateBarCouncil: "MP State Bar Council",
        chamberAddress: "Chamber 77",
        practiceAreas: ["Civil"],
        publicVisibility: { showInDirectory: true, showPhone: false, showEmail: false, showChamber: true },
      });
    assert.equal(updateRes.status, 200);

    // Admin verifies profile
    const profileId = updateRes.body.data.profile._id;
    await request(app)
      .patch(`/api/v1/members/admin/${profileId}/directory-status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "verified", showInDirectory: true });

    const dirRes = await request(app).get(`/api/v1/members/directory/${profileId}`);
    assert.equal(dirRes.status, 200);
    assert.equal(dirRes.body.data.member.phone, null);
    assert.equal(dirRes.body.data.member.email, null);
    assert.equal(dirRes.body.data.member.chamberAddress, "Chamber 77");
  });

  it("Membership Application -> Payment Order & HMAC Signature Verification -> Admin Approval flow", async () => {
    const appRes = await request(app)
      .post("/api/v1/memberships/applications")
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ categoryId: ordinaryCategoryId, declarationAccepted: true });
    assert.equal(appRes.status, 201);
    memberAppId = appRes.body.data.application._id;

    // Create payment order (DB fee = 3500 + 200 = 3700)
    const orderRes = await request(app)
      .post("/api/v1/payments/create-order")
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ paymentType: "admission", categoryId: ordinaryCategoryId, applicationId: memberAppId });
    assert.equal(orderRes.status, 201);
    assert.equal(orderRes.body.data.payment.amount, 3700);
    memberPaymentId = orderRes.body.data.payment._id;

    const helper = orderRes.body.data.gatewayOrder.sandboxHelper;

    // Tampered signature must fail
    const badVerify = await request(app)
      .post("/api/v1/payments/verify")
      .set("Authorization", `Bearer ${memberToken}`)
      .send({
        paymentId: memberPaymentId,
        gatewayOrderId: helper.gatewayOrderId,
        gatewayPaymentId: helper.gatewayPaymentId,
        gatewaySignature: "tampered_invalid_signature",
      });
    assert.equal(badVerify.status, 400);

    // Valid HMAC signature must succeed
    const goodVerify = await request(app)
      .post("/api/v1/payments/verify")
      .set("Authorization", `Bearer ${memberToken}`)
      .send({
        paymentId: memberPaymentId,
        gatewayOrderId: helper.gatewayOrderId,
        gatewayPaymentId: helper.gatewayPaymentId,
        gatewaySignature: helper.gatewaySignature,
      });
    assert.equal(goodVerify.status, 200);
    assert.equal(goodVerify.body.data.payment.status, "verified");
    assert.ok(goodVerify.body.data.payment.receiptNumber);

    // IDOR check: Member 2 cannot view Member 1's receipt
    const idorReceipt = await request(app)
      .get(`/api/v1/payments/${memberPaymentId}/receipt`)
      .set("Authorization", `Bearer ${member2Token}`);
    assert.equal(idorReceipt.status, 403);

    // Admin approves application
    const approveRes = await request(app)
      .patch(`/api/v1/memberships/admin/applications/${memberAppId}/review`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ decision: "approved", remarks: "All documents verified" });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.body.data.membership.status, "active");
    assert.ok(approveRes.body.data.membership.membershipIdCode.startsWith("DBA-"));
  });

  it("Global rate limiter shares one counter per user/IP across routes and excludes /api/v1/health", async () => {
    const origGlobalMax = GLOBAL_RATE_LIMIT.maxRequests;
    const origGlobalEnabled = RATE_LIMIT_SETTINGS.global.enabled;
    const origInternalEnabled = RATE_LIMIT_SETTINGS.internal.enabled;
    defaultRateLimitStore.clear();

    try {
      RATE_LIMIT_SETTINGS.global.enabled = true;
      RATE_LIMIT_SETTINGS.internal.enabled = false;
      GLOBAL_RATE_LIMIT.maxRequests = 4;

      // Authenticated user hits different endpoints sharing the same global user_<id> bucket
      const r1 = await request(app).get("/api/v1/public/homepage").set("Authorization", `Bearer ${memberToken}`);
      const r2 = await request(app).get("/api/v1/members/me/profile").set("Authorization", `Bearer ${memberToken}`);
      const r3 = await request(app).get("/api/v1/notifications/me").set("Authorization", `Bearer ${memberToken}`);
      const r4 = await request(app).get("/api/v1/events").set("Authorization", `Bearer ${memberToken}`);
      assert.equal(r1.status, 200);
      assert.equal(r2.status, 200);
      assert.equal(r3.status, 200);
      assert.equal(r4.status, 200);

      // 5th request to ANY API route is rejected with 429
      const blocked = await request(app).get("/api/v1/public/homepage").set("Authorization", `Bearer ${memberToken}`);
      assert.equal(blocked.status, 429);
      assert.equal(blocked.body.error, "RATE_LIMITED");

      // Another authenticated user (different user ID) still succeeds independently
      const otherUser = await request(app).get("/api/v1/public/homepage").set("Authorization", `Bearer ${member2Token}`);
      assert.equal(otherUser.status, 200);

      // Health endpoint stays excluded even if global limit is exhausted for guest IP
      for (let i = 0; i < 4; i++) {
        const g = await request(app).get("/api/v1/public/homepage");
        assert.equal(g.status, 200);
      }
      const guestBlocked = await request(app).get("/api/v1/events");
      assert.equal(guestBlocked.status, 429);

      const healthOk = await request(app).get("/api/v1/health");
      assert.equal(healthOk.status, 200);
    } finally {
      GLOBAL_RATE_LIMIT.maxRequests = origGlobalMax;
      RATE_LIMIT_SETTINGS.global.enabled = origGlobalEnabled;
      RATE_LIMIT_SETTINGS.internal.enabled = origInternalEnabled;
      defaultRateLimitStore.clear();
    }
  });

  it("Internal route-specific limits enforce role quotas independently and respect ON/OFF switches", async () => {
    const origGlobalMax = GLOBAL_RATE_LIMIT.maxRequests;
    const origGlobalEnabled = RATE_LIMIT_SETTINGS.global.enabled;
    const origInternalEnabled = RATE_LIMIT_SETTINGS.internal.enabled;
    const origProfileEnabled = RATE_LIMIT_CONFIG.profileUpdate.enabled;
    const origAdvocateLimit = RATE_LIMIT_CONFIG.profileUpdate.limits.advocate;
    const origSuperAdminLimit = RATE_LIMIT_CONFIG.profileUpdate.limits.superAdmin;
    defaultRateLimitStore.clear();

    try {
      RATE_LIMIT_SETTINGS.global.enabled = true;
      RATE_LIMIT_SETTINGS.internal.enabled = true;
      GLOBAL_RATE_LIMIT.maxRequests = 100;
      RATE_LIMIT_CONFIG.profileUpdate.enabled = true;
      RATE_LIMIT_CONFIG.profileUpdate.limits.advocate = 2;
      RATE_LIMIT_CONFIG.profileUpdate.limits.superAdmin = 4;

      const validProfile = {
        fullName: "Adv. Rate Limit Test",
        enrollmentNumber: "MP/9999/2024",
        stateBarCouncil: "MP State Bar Council",
        chamberAddress: "Chamber 77",
        practiceAreas: ["Civil"],
      };

      // ADVOCATE hits internal profileUpdate limit at request 3
      const p1 = await request(app)
        .put("/api/v1/members/me/profile")
        .set("Authorization", `Bearer ${memberToken}`)
        .send(validProfile);
      const p2 = await request(app)
        .put("/api/v1/members/me/profile")
        .set("Authorization", `Bearer ${memberToken}`)
        .send(validProfile);
      const p3 = await request(app)
        .put("/api/v1/members/me/profile")
        .set("Authorization", `Bearer ${memberToken}`)
        .send(validProfile);
      assert.equal(p1.status, 200);
      assert.equal(p2.status, 200);
      assert.equal(p3.status, 429);

      // ADMIN receives its higher role-specific limit (4 vs 2 for ADVOCATE)
      for (let i = 0; i < 4; i++) {
        const aOk = await request(app)
          .put("/api/v1/members/me/profile")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ ...validProfile, fullName: "Admin Rate Limit Test", enrollmentNumber: "MP/8888/2020" });
        assert.equal(aOk.status, 200);
      }
      const aBlocked = await request(app)
        .put("/api/v1/members/me/profile")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ ...validProfile, fullName: "Admin Rate Limit Test", enrollmentNumber: "MP/8888/2020" });
      assert.equal(aBlocked.status, 429);

      // Independent keys: global counter still allows other routes for the same ADVOCATE
      const otherRoute = await request(app)
        .get("/api/v1/public/homepage")
        .set("Authorization", `Bearer ${memberToken}`);
      assert.equal(otherRoute.status, 200);

      // Disabling individual policy skips only that policy while keeping internal enabled
      RATE_LIMIT_CONFIG.profileUpdate.enabled = false;
      const skippedIndividual = await request(app)
        .put("/api/v1/members/me/profile")
        .set("Authorization", `Bearer ${memberToken}`)
        .send(validProfile);
      assert.equal(skippedIndividual.status, 200);

      // Re-enable policy, then turn OFF internal switch -> skips internal check while global still runs
      RATE_LIMIT_CONFIG.profileUpdate.enabled = true;
      RATE_LIMIT_SETTINGS.internal.enabled = false;
      const skippedInternal = await request(app)
        .put("/api/v1/members/me/profile")
        .set("Authorization", `Bearer ${memberToken}`)
        .send(validProfile);
      assert.equal(skippedInternal.status, 200);

      // OFF + OFF disables rate limiting completely
      RATE_LIMIT_SETTINGS.global.enabled = false;
      GLOBAL_RATE_LIMIT.maxRequests = 1;
      const noLimit1 = await request(app).get("/api/v1/public/homepage");
      const noLimit2 = await request(app).get("/api/v1/public/homepage");
      assert.equal(noLimit1.status, 200);
      assert.equal(noLimit2.status, 200);
    } finally {
      GLOBAL_RATE_LIMIT.maxRequests = origGlobalMax;
      RATE_LIMIT_SETTINGS.global.enabled = origGlobalEnabled;
      RATE_LIMIT_SETTINGS.internal.enabled = origInternalEnabled;
      RATE_LIMIT_CONFIG.profileUpdate.enabled = origProfileEnabled;
      RATE_LIMIT_CONFIG.profileUpdate.limits.advocate = origAdvocateLimit;
      RATE_LIMIT_CONFIG.profileUpdate.limits.superAdmin = origSuperAdminLimit;
      defaultRateLimitStore.clear();
    }
  });

  it("InMemoryRateLimitStore performs lazy expiration and periodic cleanup", async () => {
    const store = new InMemoryRateLimitStore({ cleanupIntervalMs: 60 * 60 * 1000 });
    try {
      const t0 = 1_000_000;
      const first = await store.increment("rate-limit:global:user_1", 1000, t0);
      assert.equal(first.count, 1);

      const second = await store.increment("rate-limit:global:user_1", 1000, t0 + 500);
      assert.equal(second.count, 2);

      // After expiration window, lazy reset restarts counter at 1
      const afterReset = await store.increment("rate-limit:global:user_1", 1000, t0 + 1500);
      assert.equal(afterReset.count, 1);

      // Expired entries are purged by cleanup()
      await store.increment("rate-limit:documentUpload:user_2", 500, t0 + 1500);
      const removed = store.cleanup(t0 + 2600);
      assert.equal(removed, 2);
      assert.equal(store.get("rate-limit:global:user_1", t0 + 2600), null);
    } finally {
      store.destroy();
    }
  });

  it("Centralized User Module serves shared profile, directory & admin routes across eligible roles", async () => {
    defaultRateLimitStore.clear();

    const dirRes = await request(app).get("/api/v1/users/directory");
    assert.equal(dirRes.status, 200);
    assert.equal(dirRes.body.success, true);

    const clerkLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "clerk@districtbarassociation.org", password: "Member@12345" });
    assert.equal(clerkLogin.status, 200);
    const clerkToken = clerkLogin.body.data.accessToken;

    // Shared /users/me/profile works for Clerk without forcing Advocate Bar Enrollment ID
    const sharedClerkUpdate = await request(app)
      .put("/api/v1/users/me/profile")
      .set("Authorization", `Bearer ${clerkToken}`)
      .send({ fullName: "Ramesh Kumar Tiwari", courtAffiliation: "Civil Court Block B" });
    assert.equal(sharedClerkUpdate.status, 200);

    // Admin profile moderation route under centralized /users/admin works
    const adminProfiles = await request(app)
      .get("/api/v1/users/admin/profiles")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(adminProfiles.status, 200);
    assert.ok(Array.isArray(adminProfiles.body.data.profiles));
  });

  it("Centralized Auth Module supports OTP verification and session management", async () => {
    defaultRateLimitStore.clear();

    const otpReq = await request(app)
      .post("/api/v1/auth/otp/request")
      .send({ email: "clerk@districtbarassociation.org", purpose: "email_verification" });
    assert.equal(otpReq.status, 200);
    assert.ok(otpReq.body.data.devOtp);

    const otpVerify = await request(app)
      .post("/api/v1/auth/otp/verify")
      .send({
        email: "clerk@districtbarassociation.org",
        otp: otpReq.body.data.devOtp,
        purpose: "email_verification",
      });
    assert.equal(otpVerify.status, 200);
    assert.equal(otpVerify.body.data.verified, true);
    assert.equal(otpVerify.body.data.isEmailVerified, true);

    const sessionsRes = await request(app)
      .get("/api/v1/auth/sessions")
      .set("Authorization", `Bearer ${memberToken}`);
    assert.equal(sessionsRes.status, 200);
    assert.ok(sessionsRes.body.data.sessions.length >= 1);

    const sessionId = sessionsRes.body.data.sessions[0]._id;
    const revokeRes = await request(app)
      .delete(`/api/v1/auth/sessions/${sessionId}`)
      .set("Authorization", `Bearer ${memberToken}`);
    assert.equal(revokeRes.status, 200);
  });
});
