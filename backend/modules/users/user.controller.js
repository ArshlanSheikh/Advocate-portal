import User from "./user.model.js";
import UserProfile from "./userProfile.model.js";
import { Membership } from "../memberships/membership.model.js";
import Payment from "../payments/payment.model.js";
import Notification from "../notifications/notification.model.js";
import Event from "../events/event.model.js";

const DESIGNATION_BY_ROLE = {
  ADVOCATE: ["Advocate", "Senior Advocate"],
  CLERK: ["Clerk"],
  TYPIST: ["Typist"],
  STAMP_VENDOR: ["Stamp Vendor"],
};

const getMyDashboard = async (req, res, next) => {
  try {
    const [
      user,
      profile,
      activeMembership,
      pendingPaymentsCount,
      unreadNotificationsCount,
      upcomingEvents,
    ] = await Promise.all([
      User.findById(req.user.id).select("fullName email mobile role accountStatus isEmailVerified").lean(),
      UserProfile.findOne({ userId: req.user.id }).lean(),
      Membership.findOne({ userId: req.user.id, status: { $in: ["active", "pending"] } })
        .populate("categoryId", "name admissionFee renewalFee durationMonths")
        .lean(),
      Payment.countDocuments({ userId: req.user.id, status: { $in: ["created", "pending"] } }),
      Notification.countDocuments({ userId: req.user.id, isRead: false }),
      Event.find({ status: "published", eventDate: { $gte: new Date() } }).sort({ eventDate: 1 }).limit(3).lean(),
    ]);

    return res.status(200).json({
      success: true,
      message: "User dashboard overview retrieved",
      data: {
        user,
        profile,
        membership: activeMembership || null,
        pendingPaymentsCount,
        unreadNotificationsCount,
        upcomingEvents,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const getMyProfile = async (req, res, next) => {
  try {
    const [user, profile] = await Promise.all([
      User.findById(req.user.id).select("fullName email mobile role accountStatus isEmailVerified").lean(),
      UserProfile.findOne({ userId: req.user.id }).lean(),
    ]);

    return res.status(200).json({
      success: true,
      message: "User profile retrieved",
      data: { user, profile },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const updateMyProfile = async (req, res, next) => {
  try {
    const incoming = req.body || {};
    const requiredFields =
      req.user.role === "ADVOCATE"
        ? ["fullName", "enrollmentNumber", "stateBarCouncil"]
        : ["fullName"];
    const missingFields = requiredFields.filter(
      (f) => incoming[f] === null || incoming[f] === undefined || String(incoming[f]).trim() === ""
    );

    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Required profile fields are missing",
        data: null,
        error: missingFields,
      });
    }

    let profile = await UserProfile.findOne({ userId: req.user.id });
    if (!profile) {
      profile = new UserProfile({ userId: req.user.id });
    }

    profile.fullName = String(incoming.fullName).trim();
    if (incoming.mobile) {
      await User.updateOne(
        { _id: req.user.id },
        { $set: { fullName: profile.fullName, mobile: String(incoming.mobile).trim() } }
      );
    } else {
      await User.updateOne({ _id: req.user.id }, { $set: { fullName: profile.fullName } });
    }

    if (incoming.dateOfBirth) profile.dateOfBirth = new Date(incoming.dateOfBirth);
    if (incoming.address && typeof incoming.address === "object") {
      profile.address = {
        line1: String(incoming.address.line1 || "").trim(),
        city: String(incoming.address.city || "").trim(),
        state: String(incoming.address.state || "").trim(),
        postalCode: String(incoming.address.postalCode || "").trim(),
      };
    }

    const allowedDesignations = DESIGNATION_BY_ROLE[req.user.role] || [
      "Advocate",
      "Senior Advocate",
      "Clerk",
      "Typist",
      "Stamp Vendor",
      "Other",
    ];
    if (allowedDesignations.includes(incoming.professionalDesignation)) {
      profile.professionalDesignation = incoming.professionalDesignation;
    } else if (!profile.professionalDesignation) {
      profile.professionalDesignation = allowedDesignations[0] || "Other";
    }

    if (incoming.enrollmentNumber) {
      profile.enrollmentNumber = String(incoming.enrollmentNumber).trim().toUpperCase();
    }
    if (incoming.enrollmentDate) profile.enrollmentDate = new Date(incoming.enrollmentDate);
    if (incoming.enrollmentYear) profile.enrollmentYear = Number(incoming.enrollmentYear);
    if (incoming.stateBarCouncil !== undefined) profile.stateBarCouncil = String(incoming.stateBarCouncil).trim();
    if (incoming.courtAffiliation !== undefined) profile.courtAffiliation = String(incoming.courtAffiliation).trim();
    if (incoming.chamberAddress !== undefined) profile.chamberAddress = String(incoming.chamberAddress).trim();
    if (Array.isArray(incoming.practiceAreas)) {
      profile.practiceAreas = incoming.practiceAreas.map((p) => String(p).trim()).filter(Boolean);
    }
    if (incoming.experienceYears !== undefined) {
      profile.experienceYears = Math.max(0, Number(incoming.experienceYears) || 0);
    }
    if (incoming.bio !== undefined) profile.bio = String(incoming.bio).trim();

    if (incoming.publicVisibility && typeof incoming.publicVisibility === "object") {
      profile.publicVisibility = {
        showInDirectory: Boolean(incoming.publicVisibility.showInDirectory),
        showPhone: Boolean(incoming.publicVisibility.showPhone),
        showEmail: Boolean(incoming.publicVisibility.showEmail),
        showChamber:
          incoming.publicVisibility.showChamber !== undefined
            ? Boolean(incoming.publicVisibility.showChamber)
            : true,
      };
    }

    if (profile.verificationStatus === "incomplete") {
      profile.verificationStatus = "pending_review";
    }

    await profile.save();

    return res.status(200).json({
      success: true,
      message: "User profile updated successfully",
      data: { profile },
      error: null,
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This registration or enrollment number is already linked to another account",
        data: null,
        error: ["enrollmentNumber"],
      });
    }
    next(err);
  }
};

const updateMyPhoto = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Profile photo file is required",
        data: null,
        error: ["photo"],
      });
    }

    const profilePhotoUrl = `/uploads/public/avatars/${req.file.filename}`;
    const profile = await UserProfile.findOneAndUpdate(
      { userId: req.user.id },
      { $set: { profilePhotoUrl } },
      { new: true }
    );

    return res.status(200).json({
      success: true,
      message: "Profile photograph updated",
      data: { profilePhotoUrl, profile },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

export { getMyDashboard, getMyProfile, updateMyProfile, updateMyPhoto };
