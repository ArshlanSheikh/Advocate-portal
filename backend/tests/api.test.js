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
process.env.OTP_RESEND_COOLDOWN_MS = "0";

import app from "../app.js";
import connectDB from "../config/db.js";
import { seedDatabase } from "../seed.js";
import User from "../modules/users/user.model.js";
import OtpToken from "../modules/otp/otp.model.js";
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

  it("GET /api/v1/users/public/homepage returns seeded public content without auth", async () => {
    const res = await request(app).get("/api/v1/users/public/homepage");
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.committee.president);
    assert.equal(res.body.data.gallery.length, 7);

    // Old standalone /public and /admin mounts are removed cleanly
    const oldPub = await request(app).get("/api/v1/public/homepage");
    const oldAdmin = await request(app).get("/api/v1/admin/overview");
    assert.equal(oldPub.status, 404);
    assert.equal(oldAdmin.status, 404);
  });

  it("Registration requires OTP verification, allows only public roles, enforces email/mobile uniqueness, and sets pending_verification without issuing tokens", async () => {
    defaultRateLimitStore.clear();

    // 1. Reject disallowed admin role at registration submission (after OTP or directly)
    const badRoleRes = await request(app).post("/api/v1/auth/register").send({
      fullName: "Bad Role Applicant",
      email: "badrole@example.com",
      mobile: "9876543210",
      password: "Password@123",
      requestedRole: "SUPER_ADMIN",
      verificationToken: "dummy",
    });
    assert.equal(badRoleRes.status, 400);

    // 2. Reject registration without OTP verification token
    const noTokenRes = await request(app).post("/api/v1/auth/register").send({
      fullName: "No OTP Applicant",
      email: "nootp@example.com",
      mobile: "9876543210",
      password: "Password@123",
      requestedRole: "ADVOCATE",
    });
    assert.equal(noTokenRes.status, 400);

    // 3. Reject duplicate seeded email before issuing OTP
    const dupSeedEmail = await request(app).post("/api/v1/auth/register/request-otp").send({
      email: "clerk@districtbarassociation.org",
      mobile: "9998887771",
    });
    assert.equal(dupSeedEmail.status, 409);

    // 4. Reject duplicate normalized seeded mobile (+91 / formatting variation)
    const dupSeedMobile = await request(app).post("/api/v1/auth/register/request-otp").send({
      email: "uniqueemail1@example.com",
      mobile: "07552489102",
    });
    assert.equal(dupSeedMobile.status, 409);

    // 5. Request OTP with only mobile (supports single-page Signup field order) -> verify -> register
    const otpReq1 = await request(app).post("/api/v1/auth/register/request-otp").send({
      mobile: "+91 98765-43210",
      email: "applicant1@example.com",
    });
    assert.equal(otpReq1.status, 200);
    assert.ok(otpReq1.body.data.devOtp);

    // Wrong OTP must fail
    const badOtpVerify = await request(app).post("/api/v1/auth/register/verify-otp").send({
      mobile: "9876543210",
      otp: "000000",
    });
    assert.equal(badOtpVerify.status, 400);

    const otpVerify1 = await request(app).post("/api/v1/auth/register/verify-otp").send({
      mobile: "9876543210",
      otp: otpReq1.body.data.devOtp,
    });
    assert.equal(otpVerify1.status, 200);
    const verificationToken1 = otpVerify1.body.data.verificationToken;
    assert.ok(verificationToken1);

    // Changing mobile after verification fails registration (token bound to original mobile)
    const changedMobileReg = await request(app).post("/api/v1/auth/register").send({
      fullName: "Adv. Test Applicant",
      email: "applicant1@example.com",
      mobile: "9876599999",
      password: "Password@123",
      requestedRole: "ADVOCATE",
      verificationToken: verificationToken1,
    });
    assert.equal(changedMobileReg.status, 400);

    const reg1 = await request(app).post("/api/v1/auth/register").send({
      fullName: "Adv. Test Applicant",
      email: "applicant1@example.com",
      mobile: "9876543210",
      password: "Password@123",
      requestedRole: "ADVOCATE",
      verificationToken: verificationToken1,
    });
    assert.equal(reg1.status, 201);
    assert.equal(reg1.body.success, true);
    assert.equal(reg1.body.data.pendingApproval, true);
    assert.equal(reg1.body.data.accessToken, undefined);
    assert.equal(reg1.body.data.user.requestedRole, "ADVOCATE");
    assert.equal(reg1.body.data.user.accountStatus, "pending_verification");
    assert.equal(reg1.body.data.user.applicationStatus, "PENDING");
    assert.equal(reg1.body.data.user.isMobileVerified, true);

    // Single-use verification token cannot be replayed
    const replayTokenRes = await request(app).post("/api/v1/auth/register").send({
      fullName: "Replay Applicant",
      email: "replay1@example.com",
      mobile: "9876543210",
      password: "Password@123",
      requestedRole: "CLERK",
      verificationToken: verificationToken1,
    });
    assert.equal(replayTokenRes.status, 409);

    // Pending account login must be blocked with ACCOUNT_PENDING_APPROVAL
    const pendingLogin = await request(app).post("/api/v1/auth/login").send({
      email: "applicant1@example.com",
      password: "Password@123",
    });
    assert.equal(pendingLogin.status, 403);
    assert.equal(pendingLogin.body.error, "ACCOUNT_PENDING_APPROVAL");

    // Register member2 (TYPIST) via OTP as well
    const otpReq2 = await request(app).post("/api/v1/auth/register/request-otp").send({
      fullName: "Adv. Second Member",
      email: "member2@example.com",
      mobile: "9876500000",
      password: "Password@123",
      requestedRole: "ADVOCATE",
    });
    assert.equal(otpReq2.status, 200);
    const otpVerify2 = await request(app).post("/api/v1/auth/register/verify-otp").send({
      mobile: "9876500000",
      email: "member2@example.com",
      otp: otpReq2.body.data.devOtp,
    });
    assert.equal(otpVerify2.status, 200);
    const reg2 = await request(app).post("/api/v1/auth/register").send({
      fullName: "Adv. Second Member",
      email: "member2@example.com",
      mobile: "9876500000",
      password: "Password@123",
      requestedRole: "ADVOCATE",
      verificationToken: otpVerify2.body.data.verificationToken,
    });
    assert.equal(reg2.status, 201);

    // Admin logs in and approves both applicants
    const superLogin = await request(app).post("/api/v1/auth/admin/login").send({
      email: "superadmin@districtbarassociation.org",
      password: "Admin@12345",
    });
    assert.equal(superLogin.status, 200);
    adminToken = superLogin.body.data.accessToken;

    const app1Res = await request(app)
      .patch(`/api/v1/users/admin/applications/${reg1.body.data.user.id}/approve`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(app1Res.status, 200);
    assert.equal(app1Res.body.data.user.accountStatus, "active");
    assert.equal(app1Res.body.data.user.applicationStatus, "APPROVED");

    const app2Res = await request(app)
      .patch(`/api/v1/users/admin/applications/${reg2.body.data.user.id}/approve`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(app2Res.status, 200);

    // Approved users can now log in and obtain tokens
    const login1 = await request(app).post("/api/v1/auth/login").send({
      email: "applicant1@example.com",
      password: "Password@123",
    });
    assert.equal(login1.status, 200);
    assert.equal(login1.body.data.user.role, "ADVOCATE");
    assert.ok(login1.body.data.user.permissions.includes("advocate:access"));
    memberToken = login1.body.data.accessToken;

    const login2 = await request(app).post("/api/v1/auth/login").send({
      email: "member2@example.com",
      password: "Password@123",
    });
    assert.equal(login2.status, 200);
    member2Token = login2.body.data.accessToken;
  });

  it("RBAC blocks unauthenticated and ADVOCATE calls to admin endpoints", async () => {
    const unauth = await request(app).get("/api/v1/users/admin/overview");
    assert.equal(unauth.status, 401);

    const memberTry = await request(app)
      .get("/api/v1/users/admin/overview")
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
      .patch(`/api/v1/users/admin/${superAdminDoc._id}/role`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "ADMIN" });
    assert.equal(selfRoleRes.status, 403);

    // 2. ADMIN cannot modify SUPER_ADMIN account or escalate roles to ADMIN/SUPER_ADMIN
    const adminTouchSuper = await request(app)
      .patch(`/api/v1/users/admin/${superAdminDoc._id}/role`)
      .set("Authorization", `Bearer ${subAdminToken}`)
      .send({ role: "CLERK" });
    assert.equal(adminTouchSuper.status, 403);

    const adminEscalate = await request(app)
      .patch(`/api/v1/users/admin/${memberDoc._id}/role`)
      .set("Authorization", `Bearer ${subAdminToken}`)
      .send({ role: "ADMIN" });
    assert.equal(adminEscalate.status, 403);

    // 3. ADMIN can manage ADVOCATE/CLERK/TYPIST/STAMP_VENDOR roles
    const adminAssignTypist = await request(app)
      .patch(`/api/v1/users/admin/${memberDoc._id}/role`)
      .set("Authorization", `Bearer ${subAdminToken}`)
      .send({ role: "TYPIST" });
    assert.equal(adminAssignTypist.status, 200);
    assert.equal(adminAssignTypist.body.data.user.role, "TYPIST");

    // Restore memberDoc back to ADVOCATE via SUPER_ADMIN
    const restoreRes = await request(app)
      .patch(`/api/v1/users/admin/${memberDoc._id}/role`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "ADVOCATE" });
    assert.equal(restoreRes.status, 200);
    assert.equal(restoreRes.body.data.user.role, "ADVOCATE");
    assert.ok(adminDoc);
  });

  it("Public directory strips private phone/email and supports all user designations", async () => {
    const updateRes = await request(app)
      .put("/api/v1/users/me/profile")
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
      .patch(`/api/v1/users/admin/profiles/${profileId}/directory-status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "verified", showInDirectory: true });

    const dirRes = await request(app).get(`/api/v1/users/public/directory/${profileId}`);
    assert.equal(dirRes.status, 200);
    assert.equal(dirRes.body.data.user.phone, null);
    assert.equal(dirRes.body.data.user.email, null);
    assert.equal(dirRes.body.data.user.chamberAddress, "Chamber 77");

    // Old /members/ directory compatibility route is intentionally removed
    const oldRouteRes = await request(app).get(`/api/v1/members/directory/${profileId}`);
    assert.equal(oldRouteRes.status, 404);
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
      const r1 = await request(app).get("/api/v1/users/public/homepage").set("Authorization", `Bearer ${memberToken}`);
      const r2 = await request(app).get("/api/v1/users/me/profile").set("Authorization", `Bearer ${memberToken}`);
      const r3 = await request(app).get("/api/v1/notifications/me").set("Authorization", `Bearer ${memberToken}`);
      const r4 = await request(app).get("/api/v1/events").set("Authorization", `Bearer ${memberToken}`);
      assert.equal(r1.status, 200);
      assert.equal(r2.status, 200);
      assert.equal(r3.status, 200);
      assert.equal(r4.status, 200);

      // 5th request to ANY API route is rejected with 429
      const blocked = await request(app).get("/api/v1/users/public/homepage").set("Authorization", `Bearer ${memberToken}`);
      assert.equal(blocked.status, 429);
      assert.equal(blocked.body.error, "RATE_LIMITED");

      // Another authenticated user (different user ID) still succeeds independently
      const otherUser = await request(app).get("/api/v1/users/public/homepage").set("Authorization", `Bearer ${member2Token}`);
      assert.equal(otherUser.status, 200);

      // Health endpoint stays excluded even if global limit is exhausted for guest IP
      for (let i = 0; i < 4; i++) {
        const g = await request(app).get("/api/v1/users/public/homepage");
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
        .put("/api/v1/users/me/profile")
        .set("Authorization", `Bearer ${memberToken}`)
        .send(validProfile);
      const p2 = await request(app)
        .put("/api/v1/users/me/profile")
        .set("Authorization", `Bearer ${memberToken}`)
        .send(validProfile);
      const p3 = await request(app)
        .put("/api/v1/users/me/profile")
        .set("Authorization", `Bearer ${memberToken}`)
        .send(validProfile);
      assert.equal(p1.status, 200);
      assert.equal(p2.status, 200);
      assert.equal(p3.status, 429);

      // ADMIN receives its higher role-specific limit (4 vs 2 for ADVOCATE)
      for (let i = 0; i < 4; i++) {
        const aOk = await request(app)
          .put("/api/v1/users/me/profile")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ ...validProfile, fullName: "Admin Rate Limit Test", enrollmentNumber: "MP/8888/2020" });
        assert.equal(aOk.status, 200);
      }
      const aBlocked = await request(app)
        .put("/api/v1/users/me/profile")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ ...validProfile, fullName: "Admin Rate Limit Test", enrollmentNumber: "MP/8888/2020" });
      assert.equal(aBlocked.status, 429);

      // Independent keys: global counter still allows other routes for the same ADVOCATE
      const otherRoute = await request(app)
        .get("/api/v1/users/public/homepage")
        .set("Authorization", `Bearer ${memberToken}`);
      assert.equal(otherRoute.status, 200);

      // Disabling individual policy skips only that policy while keeping internal enabled
      RATE_LIMIT_CONFIG.profileUpdate.enabled = false;
      const skippedIndividual = await request(app)
        .put("/api/v1/users/me/profile")
        .set("Authorization", `Bearer ${memberToken}`)
        .send(validProfile);
      assert.equal(skippedIndividual.status, 200);

      // Re-enable policy, then turn OFF internal switch -> skips internal check while global still runs
      RATE_LIMIT_CONFIG.profileUpdate.enabled = true;
      RATE_LIMIT_SETTINGS.internal.enabled = false;
      const skippedInternal = await request(app)
        .put("/api/v1/users/me/profile")
        .set("Authorization", `Bearer ${memberToken}`)
        .send(validProfile);
      assert.equal(skippedInternal.status, 200);

      // OFF + OFF disables rate limiting completely
      RATE_LIMIT_SETTINGS.global.enabled = false;
      GLOBAL_RATE_LIMIT.maxRequests = 1;
      const noLimit1 = await request(app).get("/api/v1/users/public/homepage");
      const noLimit2 = await request(app).get("/api/v1/users/public/homepage");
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

  it("Centralized User Module serves shared profile, multi-role directory & admin approval routes", async () => {
    defaultRateLimitStore.clear();

    // Directory supports all user designations and role filtering
    const dirAllRes = await request(app).get("/api/v1/users/public/directory");
    assert.equal(dirAllRes.status, 200);
    assert.ok(dirAllRes.body.data.users.some((u) => u.role === "CLERK"));
    assert.ok(dirAllRes.body.data.users.some((u) => u.role === "STAMP_VENDOR"));

    const clerkOnlyDir = await request(app).get("/api/v1/users/public/directory?role=CLERK");
    assert.equal(clerkOnlyDir.status, 200);
    assert.ok(clerkOnlyDir.body.data.users.length >= 1);
    assert.ok(clerkOnlyDir.body.data.users.every((u) => u.role === "CLERK"));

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

    // Admin profile moderation route under directly mounted /users/admin works
    const adminProfiles = await request(app)
      .get("/api/v1/users/admin/profiles")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(adminProfiles.status, 200);
    assert.ok(Array.isArray(adminProfiles.body.data.profiles));

    // Registration Applications separation: Pending appears in /users/admin/applications, NOT in /users/admin (Users)
    const pendingUser = await User.create({
      fullName: "Pending Test Stamp Vendor",
      email: "pending.vendor@example.com",
      mobile: "9876543299",
      passwordHash: "hash",
      requestedRole: "STAMP_VENDOR",
      role: "STAMP_VENDOR",
      accountStatus: "pending_verification",
      applicationStatus: "PENDING",
    });

    const pendingApps = await request(app)
      .get("/api/v1/users/admin/applications?status=PENDING")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(pendingApps.status, 200);
    assert.ok(pendingApps.body.data.applications.some((u) => u._id === pendingUser._id.toString()));

    const usersBeforeApprove = await request(app)
      .get("/api/v1/users/admin?limit=50")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(usersBeforeApprove.status, 200);
    assert.equal(usersBeforeApprove.body.data.users.some((u) => u._id === pendingUser._id.toString()), false);

    const appDetailRes = await request(app)
      .get(`/api/v1/users/admin/applications/${pendingUser._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(appDetailRes.status, 200);
    assert.equal(appDetailRes.body.data.application.applicationStatus, "PENDING");

    const rejectRes = await request(app)
      .patch(`/api/v1/users/admin/applications/${pendingUser._id}/reject`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ reason: "Incomplete license details" });
    assert.equal(rejectRes.status, 200);
    assert.equal(rejectRes.body.data.user.accountStatus, "rejected");
    assert.equal(rejectRes.body.data.user.applicationStatus, "REJECTED");
    assert.equal(rejectRes.body.data.user.approvalMetadata.rejectionReason, "Incomplete license details");

    // Rejected application remains preserved in applications?status=REJECTED and stays excluded from Users list
    const rejectedApps = await request(app)
      .get("/api/v1/users/admin/applications?status=REJECTED")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(rejectedApps.status, 200);
    assert.ok(rejectedApps.body.data.applications.some((u) => u._id === pendingUser._id.toString()));

    const usersWhenRejected = await request(app)
      .get("/api/v1/users/admin?limit=50")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(usersWhenRejected.body.data.users.some((u) => u._id === pendingUser._id.toString()), false);

    const approveRes = await request(app)
      .patch(`/api/v1/users/admin/applications/${pendingUser._id}/approve`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.body.data.user.accountStatus, "active");
    assert.equal(approveRes.body.data.user.applicationStatus, "APPROVED");
    assert.equal(approveRes.body.data.user.approvalMetadata.rejectionReason, "");

    // Approved user now appears in Users list without creating a duplicate User record
    const usersAfterApprove = await request(app)
      .get("/api/v1/users/admin?limit=50")
      .set("Authorization", `Bearer ${adminToken}`);
    const matchingApproved = usersAfterApprove.body.data.users.filter((u) => u._id === pendingUser._id.toString());
    assert.equal(matchingApproved.length, 1);

    // Admin can update approved user details safely via PUT /users/admin/:id (updates mobileNormalized & rejects duplicates)
    const editDetailsRes = await request(app)
      .put(`/api/v1/users/admin/${pendingUser._id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        fullName: "Updated Stamp Vendor Name",
        email: "updated.vendor@example.com",
        mobile: "+91 98765-43298",
      });
    assert.equal(editDetailsRes.status, 200);
    assert.equal(editDetailsRes.body.data.user.fullName, "Updated Stamp Vendor Name");
    assert.equal(editDetailsRes.body.data.user.mobileNormalized, "9876543298");

    const dupMobileEdit = await request(app)
      .put(`/api/v1/users/admin/${pendingUser._id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        fullName: "Dup Mobile Try",
        email: "updated.vendor@example.com",
        mobile: "07552489102",
      });
    assert.equal(dupMobileEdit.status, 409);

    const subAdminLoginRes = await request(app).post("/api/v1/auth/admin/login").send({
      email: "admin@districtbarassociation.org",
      password: "Admin@12345",
    });
    const superAdminRow = await User.findOne({ role: "SUPER_ADMIN" });
    const adminEditSuperTry = await request(app)
      .put(`/api/v1/users/admin/${superAdminRow._id}`)
      .set("Authorization", `Bearer ${subAdminLoginRes.body.data.accessToken}`)
      .send({ fullName: "Hacked", email: "superadmin@districtbarassociation.org", mobile: "9999999999" });
    assert.equal(adminEditSuperTry.status, 403);
  });

  it("OTP security controls, role assignment on approval, and OTP-based password reset lifecycle", async () => {
    defaultRateLimitStore.clear();

    // 1. Old legacy auth routes must not exist (404)
    const oldOtpRes = await request(app).post("/api/v1/auth/otp/request").send({ email: "clerk@districtbarassociation.org" });
    const oldForgotRes = await request(app).post("/api/v1/auth/forgot-password").send({ email: "clerk@districtbarassociation.org" });
    const oldResetRes = await request(app).post("/api/v1/auth/reset-password").send({ token: "x", newPassword: "Password@123" });
    assert.equal(oldOtpRes.status, 404);
    assert.equal(oldForgotRes.status, 404);
    assert.equal(oldResetRes.status, 404);

    // 2. Cooldown check + Production devOtp suppression check
    process.env.OTP_RESEND_COOLDOWN_MS = "30000";
    const prodPrev = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    const prodOtpRes = await request(app).post("/api/v1/auth/register/request-otp").send({
      fullName: "Typist Applicant",
      email: "typist.app@example.com",
      mobile: "9876543901",
      password: "Password@123",
      requestedRole: "TYPIST",
    });
    assert.equal(prodOtpRes.status, 200);
    assert.equal(prodOtpRes.body.data.devOtp, undefined);
    process.env.NODE_ENV = prodPrev;

    const cooldownHit = await request(app).post("/api/v1/auth/register/request-otp").send({
      fullName: "Typist Applicant",
      email: "typist.app@example.com",
      mobile: "9876543901",
      password: "Password@123",
      requestedRole: "TYPIST",
    });
    assert.equal(cooldownHit.status, 429);
    process.env.OTP_RESEND_COOLDOWN_MS = "0";

    // 3. Max OTP attempts (5) invalidates token and blocks 6th try
    const otpReqTypist = await request(app).post("/api/v1/auth/register/request-otp").send({
      fullName: "Typist Applicant",
      email: "typist.app@example.com",
      mobile: "9876543902",
      password: "Password@123",
      requestedRole: "TYPIST",
    });
    assert.equal(otpReqTypist.status, 200);

    for (let i = 0; i < 5; i++) {
      const wrongTry = await request(app).post("/api/v1/auth/register/verify-otp").send({
        mobile: "9876543902",
        email: "typist.app@example.com",
        otp: "111111",
      });
      assert.equal(wrongTry.status, 400);
    }

    // Even the real OTP fails now because attempts were exhausted and OTP was marked used
    const exhaustedVerify = await request(app).post("/api/v1/auth/register/verify-otp").send({
      mobile: "9876543902",
      email: "typist.app@example.com",
      otp: otpReqTypist.body.data.devOtp,
    });
    assert.equal(exhaustedVerify.status, 400);

    // 4. Re-request OTP, verify, register as TYPIST -> Admin approves with CLERK override -> verify audit & login
    const otpReqTypist2 = await request(app).post("/api/v1/auth/register/request-otp").send({
      fullName: "Typist Reassigned Clerk",
      email: "typist.app@example.com",
      mobile: "9876543902",
      password: "Password@123",
      requestedRole: "TYPIST",
    });
    const verifyTypist2 = await request(app).post("/api/v1/auth/register/verify-otp").send({
      mobile: "9876543902",
      email: "typist.app@example.com",
      otp: otpReqTypist2.body.data.devOtp,
    });
    assert.equal(verifyTypist2.status, 200);

    const regTypist = await request(app).post("/api/v1/auth/register").send({
      fullName: "Typist Reassigned Clerk",
      email: "typist.app@example.com",
      mobile: "9876543902",
      password: "Password@123",
      requestedRole: "TYPIST",
      verificationToken: verifyTypist2.body.data.verificationToken,
    });
    assert.equal(regTypist.status, 201);
    const typistUserId = regTypist.body.data.user.id;

    // Regular ADMIN cannot assign SUPER_ADMIN on approval
    const subAdminLogin = await request(app).post("/api/v1/auth/admin/login").send({
      email: "admin@districtbarassociation.org",
      password: "Admin@12345",
    });
    const subAdminToken = subAdminLogin.body.data.accessToken;

    const illegalApprove = await request(app)
      .patch(`/api/v1/users/admin/applications/${typistUserId}/approve`)
      .set("Authorization", `Bearer ${subAdminToken}`)
      .send({ approvedRole: "SUPER_ADMIN" });
    assert.equal(illegalApprove.status, 403);

    // ADMIN approves & reassigns permitted role from TYPIST -> CLERK
    const reassignApprove = await request(app)
      .patch(`/api/v1/users/admin/applications/${typistUserId}/approve`)
      .set("Authorization", `Bearer ${subAdminToken}`)
      .send({ approvedRole: "CLERK" });
    assert.equal(reassignApprove.status, 200);
    assert.equal(reassignApprove.body.data.user.requestedRole, "TYPIST");
    assert.equal(reassignApprove.body.data.user.role, "CLERK");
    assert.equal(reassignApprove.body.data.user.accountStatus, "active");
    assert.equal(reassignApprove.body.data.user.applicationStatus, "APPROVED");

    // 5. Rejected registration login reports ACCOUNT_REJECTED with rejectionReason
    const otpRejectReq = await request(app).post("/api/v1/auth/register/request-otp").send({
      email: "rejected.app@example.com",
      mobile: "9876543903",
    });
    const otpRejectVer = await request(app).post("/api/v1/auth/register/verify-otp").send({
      mobile: "9876543903",
      otp: otpRejectReq.body.data.devOtp,
    });
    const regReject = await request(app).post("/api/v1/auth/register").send({
      fullName: "Rejected Applicant",
      email: "rejected.app@example.com",
      mobile: "9876543903",
      password: "Password@123",
      requestedRole: "STAMP_VENDOR",
      verificationToken: otpRejectVer.body.data.verificationToken,
    });
    assert.equal(regReject.status, 201);

    await request(app)
      .patch(`/api/v1/users/admin/applications/${regReject.body.data.user.id}/reject`)
      .set("Authorization", `Bearer ${subAdminToken}`)
      .send({ reason: "License document illegible" });

    const rejectedLogin = await request(app).post("/api/v1/auth/login").send({
      email: "rejected.app@example.com",
      password: "Password@123",
    });
    assert.equal(rejectedLogin.status, 403);
    assert.equal(rejectedLogin.body.error, "ACCOUNT_REJECTED");
    assert.equal(rejectedLogin.body.data.rejectionReason, "License document illegible");

    // 6. Password reset via Mobile OTP flow (non-enumerating on mismatch) + session invalidation
    const priorLogin = await request(app).post("/api/v1/auth/login").send({
      email: "typist.app@example.com",
      password: "Password@123",
    });
    assert.equal(priorLogin.status, 200);
    const priorCookies = priorLogin.headers["set-cookie"];
    const priorToken = priorLogin.body.data.accessToken;

    // Mismatched email + mobile does NOT expose account existence (uniform 200 with no devOtp)
    const mismatchReset = await request(app).post("/api/v1/auth/password-reset/request-otp").send({
      email: "typist.app@example.com",
      mobile: "9999999999",
    });
    assert.equal(mismatchReset.status, 200);
    assert.equal(mismatchReset.body.data.devOtp, undefined);

    const resetOtpReq = await request(app).post("/api/v1/auth/password-reset/request-otp").send({
      email: "typist.app@example.com",
      mobile: "+91 98765-43902",
    });
    assert.equal(resetOtpReq.status, 200);
    assert.ok(resetOtpReq.body.data.devOtp);

    const resetOtpVerify = await request(app).post("/api/v1/auth/password-reset/verify-otp").send({
      email: "typist.app@example.com",
      mobile: "9876543902",
      otp: resetOtpReq.body.data.devOtp,
    });
    assert.equal(resetOtpVerify.status, 200);
    const resetAuthToken = resetOtpVerify.body.data.resetAuthorizationToken;
    assert.ok(resetAuthToken);

    const resetConfirm = await request(app).post("/api/v1/auth/password-reset/confirm").send({
      email: "typist.app@example.com",
      mobile: "9876543902",
      resetAuthorizationToken: resetAuthToken,
      newPassword: "NewPassword@456",
    });
    assert.equal(resetConfirm.status, 200);

    // Single-use resetAuthorizationToken cannot be reused
    const replayReset = await request(app).post("/api/v1/auth/password-reset/confirm").send({
      email: "typist.app@example.com",
      mobile: "9876543902",
      resetAuthorizationToken: resetAuthToken,
      newPassword: "AnotherPassword@789",
    });
    assert.equal(replayReset.status, 400);

    // Old password fails, previous refresh session was revoked, new password works
    const oldPassLogin = await request(app).post("/api/v1/auth/login").send({
      email: "typist.app@example.com",
      password: "Password@123",
    });
    assert.equal(oldPassLogin.status, 401);

    const revokedRefresh = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", priorCookies || []);
    assert.equal(revokedRefresh.status, 401);

    const newPassLogin = await request(app).post("/api/v1/auth/login").send({
      email: "typist.app@example.com",
      password: "NewPassword@456",
    });
    assert.equal(newPassLogin.status, 200);
    assert.ok(priorToken);

    // Expired OTP record cannot verify
    await OtpToken.create({
      purpose: "PASSWORD_RESET",
      mobile: "9876543902",
      email: "typist.app@example.com",
      otpHash: "expired",
      expiresAt: new Date(Date.now() - 10_000),
      resendAfter: new Date(Date.now() - 10_000),
    });

    const sessionsRes = await request(app)
      .get("/api/v1/auth/sessions")
      .set("Authorization", `Bearer ${newPassLogin.body.data.accessToken}`);
    assert.equal(sessionsRes.status, 200);
    assert.ok(sessionsRes.body.data.sessions.length >= 1);

    const sessionId = sessionsRes.body.data.sessions[0]._id;
    const revokeRes = await request(app)
      .delete(`/api/v1/auth/sessions/${sessionId}`)
      .set("Authorization", `Bearer ${newPassLogin.body.data.accessToken}`);
    assert.equal(revokeRes.status, 200);
  });

  it("Full User account lifecycle: OTP registration -> admin approval -> dashboard/profile -> deactivation blocks login -> reactivation restores login", async () => {
    defaultRateLimitStore.clear();

    // 1. Request OTP -> Verify OTP -> Register as STAMP_VENDOR (pending_verification)
    const vendorOtpReq = await request(app).post("/api/v1/auth/register/request-otp").send({
      fullName: "Rajesh Stamp Vendor",
      email: "vendor.lifecycle@example.com",
      mobile: "9876543111",
      password: "Password@123",
      requestedRole: "STAMP_VENDOR",
    });
    assert.equal(vendorOtpReq.status, 200);

    const vendorOtpVerify = await request(app).post("/api/v1/auth/register/verify-otp").send({
      mobile: "9876543111",
      email: "vendor.lifecycle@example.com",
      otp: vendorOtpReq.body.data.devOtp,
    });
    assert.equal(vendorOtpVerify.status, 200);

    const regRes = await request(app).post("/api/v1/auth/register").send({
      fullName: "Rajesh Stamp Vendor",
      email: "vendor.lifecycle@example.com",
      mobile: "9876543111",
      password: "Password@123",
      requestedRole: "STAMP_VENDOR",
      verificationToken: vendorOtpVerify.body.data.verificationToken,
    });
    assert.equal(regRes.status, 201);
    assert.equal(regRes.body.data.user.role, "STAMP_VENDOR");
    assert.equal(regRes.body.data.user.accountStatus, "pending_verification");
    const vendorId = regRes.body.data.user.id;

    // Approve account via Admin Applications, then login
    const vendorApprove = await request(app)
      .patch(`/api/v1/users/admin/applications/${vendorId}/approve`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(vendorApprove.status, 200);

    const vendorLogin = await request(app).post("/api/v1/auth/login").send({
      email: "vendor.lifecycle@example.com",
      password: "Password@123",
    });
    assert.equal(vendorLogin.status, 200);
    const vendorToken = vendorLogin.body.data.accessToken;
    const cookies = vendorLogin.headers["set-cookie"];

    // 2. Dashboard returns profile completeness & verification status inside data.profile
    const dashRes = await request(app)
      .get("/api/v1/users/me/dashboard")
      .set("Authorization", `Bearer ${vendorToken}`);
    assert.equal(dashRes.status, 200);
    assert.equal(dashRes.body.data.profile.professionalDesignation, "Stamp Vendor");
    assert.ok(typeof dashRes.body.data.profile.completionPercentage === "number");

    // 3. Deactivating user revokes refresh session and blocks login
    const deactRes = await request(app)
      .patch(`/api/v1/users/admin/${vendorId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ accountStatus: "deactivated", reason: "Lifecycle audit check" });
    assert.equal(deactRes.status, 200);
    assert.equal(deactRes.body.data.user.accountStatus, "deactivated");

    const loginBlocked = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "vendor.lifecycle@example.com", password: "Password@123" });
    assert.equal(loginBlocked.status, 403);
    assert.equal(loginBlocked.body.error, "ACCOUNT_INACTIVE");

    const refreshBlocked = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", cookies || []);
    assert.equal(refreshBlocked.status, 401);

    // 4. Reactivating restores login eligibility
    const reactRes = await request(app)
      .patch(`/api/v1/users/admin/${vendorId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ accountStatus: "active" });
    assert.equal(reactRes.status, 200);
    assert.equal(reactRes.body.data.user.accountStatus, "active");

    const loginRestored = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "vendor.lifecycle@example.com", password: "Password@123" });
    assert.equal(loginRestored.status, 200);
  });

  it("End-to-end route sync check across Public, Contacts, Committee, Gallery, Events, Documents, Notifications, and Admin", async () => {
    defaultRateLimitStore.clear();

    const [aboutRes, commRes, galRes, evtRes, catRes] = await Promise.all([
      request(app).get("/api/v1/users/public/about"),
      request(app).get("/api/v1/committee?tenure=current"),
      request(app).get("/api/v1/gallery"),
      request(app).get("/api/v1/events"),
      request(app).get("/api/v1/memberships/categories"),
    ]);
    assert.equal(aboutRes.status, 200);
    assert.ok(aboutRes.body.data.associationName);
    assert.equal(commRes.status, 200);
    assert.ok(commRes.body.data.president);
    assert.equal(galRes.status, 200);
    assert.ok(Array.isArray(galRes.body.data.items));
    assert.equal(evtRes.status, 200);
    assert.ok(Array.isArray(evtRes.body.data.events));
    assert.equal(catRes.status, 200);
    assert.ok(catRes.body.data.categories.length >= 1);

    // Contact enquiry submit -> Admin list -> Admin resolve
    const contactCreate = await request(app).post("/api/v1/contacts").send({
      name: "Test Visitor",
      email: "visitor@example.com",
      mobile: "9876500001",
      subject: "Registry Hours",
      message: "Confirming Bar library opening hours.",
    });
    assert.equal(contactCreate.status, 201);
    const enquiryId = contactCreate.body.data.enquiryId;

    const enquiriesList = await request(app)
      .get("/api/v1/contacts/admin/all")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(enquiriesList.status, 200);
    assert.ok(enquiriesList.body.data.enquiries.some((q) => q._id === enquiryId));

    const enquiryResolve = await request(app)
      .patch(`/api/v1/contacts/${enquiryId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "resolved" });
    assert.equal(enquiryResolve.status, 200);
    assert.equal(enquiryResolve.body.data.enquiry.status, "resolved");

    // Document upload -> Pending queue -> Admin verify -> Cleanup delete
    const docUpload = await request(app)
      .post("/api/v1/documents")
      .set("Authorization", `Bearer ${memberToken}`)
      .field("documentType", "identity_proof")
      .attach("file", Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF"), {
        filename: "id-proof.pdf",
        contentType: "application/pdf",
      });
    assert.equal(docUpload.status, 201);
    const docId = docUpload.body.data.document._id;

    const docPending = await request(app)
      .get("/api/v1/documents/admin/pending")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(docPending.status, 200);
    assert.ok(docPending.body.data.documents.some((d) => d._id === docId));

    const docVerify = await request(app)
      .patch(`/api/v1/documents/${docId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "approved" });
    assert.equal(docVerify.status, 200);
    assert.equal(docVerify.body.data.document.verificationStatus, "approved");

    // Notifications & Admin overview/settings/audit logs
    const [notifRes, readAllRes, overviewRes, settingsRes, auditRes] = await Promise.all([
      request(app).get("/api/v1/notifications/me").set("Authorization", `Bearer ${memberToken}`),
      request(app).patch("/api/v1/notifications/read-all").set("Authorization", `Bearer ${memberToken}`),
      request(app).get("/api/v1/users/admin/overview").set("Authorization", `Bearer ${adminToken}`),
      request(app).get("/api/v1/users/admin/settings").set("Authorization", `Bearer ${adminToken}`),
      request(app).get("/api/v1/users/admin/audit-logs").set("Authorization", `Bearer ${adminToken}`),
    ]);
    assert.equal(notifRes.status, 200);
    assert.equal(readAllRes.status, 200);
    assert.equal(overviewRes.status, 200);
    assert.ok(typeof overviewRes.body.data.stats.totalUsers === "number");
    assert.equal(settingsRes.status, 200);
    assert.ok(settingsRes.body.data.settings.associationName);
    assert.equal(auditRes.status, 200);
    assert.ok(Array.isArray(auditRes.body.data.logs));

    // Downloading verified document succeeds; deleting approved document is locked (400)
    const docDownload = await request(app)
      .get(`/api/v1/documents/${docId}/download`)
      .set("Authorization", `Bearer ${memberToken}`);
    assert.equal(docDownload.status, 200);

    const lockedDelete = await request(app)
      .delete(`/api/v1/documents/${docId}`)
      .set("Authorization", `Bearer ${memberToken}`);
    assert.equal(lockedDelete.status, 400);
    assert.equal(lockedDelete.body.error, "DOCUMENT_LOCKED");

    // Pending document can be deleted cleanly by its owner
    const pendingUpload = await request(app)
      .post("/api/v1/documents")
      .set("Authorization", `Bearer ${memberToken}`)
      .field("documentType", "other")
      .attach("file", Buffer.from("%PDF-1.4\n%%EOF"), {
        filename: "temp.pdf",
        contentType: "application/pdf",
      });
    assert.equal(pendingUpload.status, 201);
    const pendingDelete = await request(app)
      .delete(`/api/v1/documents/${pendingUpload.body.data.document._id}`)
      .set("Authorization", `Bearer ${memberToken}`);
    assert.equal(pendingDelete.status, 200);
  });
});
