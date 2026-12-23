import crypto from "crypto";
import { MembershipCategory, MembershipApplication, Membership } from "./membership.model.js";
import UserProfile from "../users/userProfile.model.js";
import Notification from "../notifications/notification.model.js";
import { AuditLog } from "../users/admin/admin.model.js";

const addMonths = (date, months) => {
  if (!months) return null;
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
};

export const generateMembershipCode = () => {
  const year = new Date().getFullYear();
  const suffix = crypto.randomInt(1000, 9999);
  return `DBA-${year}-${suffix}`;
};

export const approveMembershipApplication = async ({ applicationId, adminId, adminRole, remarks, ipAddress }) => {
  const application = await MembershipApplication.findById(applicationId);
  if (!application) {
    const err = new Error("Membership application not found");
    err.status = 404;
    throw err;
  }

  if (application.status === "approved") {
    const err = new Error("Application is already approved");
    err.status = 400;
    throw err;
  }

  const category = await MembershipCategory.findById(application.categoryId);
  if (!category) {
    const err = new Error("Associated membership category not found");
    err.status = 404;
    throw err;
  }

  const now = new Date();
  const expiryDate = addMonths(now, category.durationMonths);

  let code = generateMembershipCode();
  while (await Membership.exists({ membershipIdCode: code })) {
    code = generateMembershipCode();
  }

  const membership = await Membership.create({
    userId: application.userId,
    categoryId: category._id,
    applicationId: application._id,
    membershipIdCode: code,
    status: "active",
    startDate: now,
    expiryDate,
  });

  application.status = "approved";
  application.reviewedBy = adminId;
  application.reviewedAt = now;
  application.reviewRemarks = remarks || "Approved by Bar Administration";
  await application.save();

  await UserProfile.updateOne(
    { userId: application.userId },
    { $set: { verificationStatus: "verified" } }
  );

  await Notification.create({
    userId: application.userId,
    title: "Membership Approved",
    message: `Your ${category.name} application has been approved. Membership ID: ${code}.`,
    type: "membership",
    relatedEntityType: "memberships",
    relatedEntityId: membership._id.toString(),
  });

  await AuditLog.create({
    actorId: adminId,
    actorRole: adminRole,
    action: "MEMBERSHIP_APPLICATION_APPROVED",
    targetCollection: "membership_applications",
    targetId: application._id.toString(),
    changesSummary: { membershipIdCode: code, category: category.name, remarks: application.reviewRemarks },
    ipAddress: ipAddress || "",
  });

  return { application, membership };
};

export const extendOrActivateMembership = async ({ userId, categoryId }) => {
  const category = await MembershipCategory.findById(categoryId);
  if (!category) return null;

  const existing = await Membership.findOne({ userId }).sort({ createdAt: -1 });
  const now = new Date();

  if (existing) {
    const baseDate = existing.expiryDate && existing.expiryDate > now ? existing.expiryDate : now;
    existing.categoryId = category._id;
    existing.status = "active";
    existing.expiryDate = addMonths(baseDate, category.durationMonths);
    existing.lastRenewedAt = now;
    await existing.save();
    return existing;
  }

  let code = generateMembershipCode();
  while (await Membership.exists({ membershipIdCode: code })) {
    code = generateMembershipCode();
  }

  return Membership.create({
    userId,
    categoryId: category._id,
    membershipIdCode: code,
    status: "active",
    startDate: now,
    expiryDate: addMonths(now, category.durationMonths),
    lastRenewedAt: now,
  });
};
