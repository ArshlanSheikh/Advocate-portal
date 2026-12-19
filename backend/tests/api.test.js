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
});
