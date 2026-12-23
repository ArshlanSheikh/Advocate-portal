import fs from "fs";
import path from "path";
import Document from "./document.model.js";
import Notification from "../notifications/notification.model.js";
import { AuditLog } from "../users/admin/admin.model.js";
import { getUploadRoot } from "../../config/storage.js";
import { hasPermission } from "../auth/auth.middleware.js";

const getMyDocuments = async (req, res, next) => {
  try {
    const documents = await Document.find({ userId: req.user.id }).sort({ createdAt: -1 }).lean();
    return res.status(200).json({
      success: true,
      message: "Member documents retrieved",
      data: { documents },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const uploadDocument = async (req, res, next) => {
  try {
    const allowedTypes = [
      "enrollment_certificate",
      "cop_certificate",
      "identity_proof",
      "profile_photo",
      "other",
    ];
    const documentType = String(req.body?.documentType || "").trim();

    if (!allowedTypes.includes(documentType)) {
      if (req.file?.path) fs.unlink(req.file.path, () => {});
      return res.status(400).json({
        success: false,
        message: "Valid documentType is required",
        data: null,
        error: ["documentType"],
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Document file is required",
        data: null,
        error: ["file"],
      });
    }

    const doc = await Document.create({
      userId: req.user.id,
      documentType,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      storageKey: path.join("private", "documents", req.file.filename),
      verificationStatus: "pending",
    });

    return res.status(201).json({
      success: true,
      message: "Document uploaded successfully",
      data: { document: doc },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const downloadDocument = async (req, res, next) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "Document not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    const isOwner = doc.userId.toString() === req.user.id;
    const isVerifier = hasPermission(req.user.permissions, "document:verify");
    if (!isOwner && !isVerifier) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this private document",
        data: null,
        error: "FORBIDDEN",
      });
    }

    const absolutePath = path.resolve(getUploadRoot(), doc.storageKey);
    if (!absolutePath.startsWith(getUploadRoot()) || !fs.existsSync(absolutePath)) {
      return res.status(404).json({
        success: false,
        message: "Document file unavailable on storage",
        data: null,
        error: "FILE_MISSING",
      });
    }

    res.setHeader("Content-Type", doc.mimeType);
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(doc.originalName)}"`);
    fs.createReadStream(absolutePath).pipe(res);
  } catch (err) {
    next(err);
  }
};

const deleteMyDocument = async (req, res, next) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "Document not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    if (doc.userId.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: "Cannot delete another member's document",
        data: null,
        error: "FORBIDDEN",
      });
    }

    if (doc.verificationStatus === "approved") {
      return res.status(400).json({
        success: false,
        message: "Verified documents cannot be deleted directly",
        data: null,
        error: "DOCUMENT_LOCKED",
      });
    }

    const absolutePath = path.resolve(getUploadRoot(), doc.storageKey);
    if (absolutePath.startsWith(getUploadRoot()) && fs.existsSync(absolutePath)) {
      fs.unlink(absolutePath, () => {});
    }

    await doc.deleteOne();

    return res.status(200).json({
      success: true,
      message: "Document deleted",
      data: null,
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const adminGetPendingDocuments = async (req, res, next) => {
  try {
    const status = String(req.query.status || "pending").trim();
    const filter = status === "all" ? {} : { verificationStatus: status };

    const documents = await Document.find(filter)
      .populate("userId", "fullName email")
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return res.status(200).json({
      success: true,
      message: "Documents retrieved",
      data: { documents },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const adminVerifyDocument = async (req, res, next) => {
  try {
    const { verificationStatus, rejectionReason } = req.body || {};
    if (!["approved", "rejected"].includes(verificationStatus)) {
      return res.status(400).json({
        success: false,
        message: "verificationStatus must be 'approved' or 'rejected'",
        data: null,
        error: ["verificationStatus"],
      });
    }

    if (verificationStatus === "rejected" && !String(rejectionReason || "").trim()) {
      return res.status(400).json({
        success: false,
        message: "Rejection reason is required when rejecting a document",
        data: null,
        error: ["rejectionReason"],
      });
    }

    const doc = await Document.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "Document not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    doc.verificationStatus = verificationStatus;
    doc.verifiedBy = req.user.id;
    doc.verifiedAt = new Date();
    doc.rejectionReason = verificationStatus === "rejected" ? String(rejectionReason).trim() : "";
    await doc.save();

    await Notification.create({
      userId: doc.userId,
      title: `Document ${verificationStatus === "approved" ? "Verified" : "Rejected"}`,
      message:
        verificationStatus === "approved"
          ? `Your ${doc.documentType.replace(/_/g, " ")} has been verified.`
          : `Your ${doc.documentType.replace(/_/g, " ")} was rejected: ${doc.rejectionReason}`,
      type: "document",
      relatedEntityType: "documents",
      relatedEntityId: doc._id.toString(),
    });

    await AuditLog.create({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: `DOCUMENT_${verificationStatus.toUpperCase()}`,
      targetCollection: "documents",
      targetId: doc._id.toString(),
      changesSummary: { verificationStatus, rejectionReason: doc.rejectionReason },
      ipAddress: req.ip || "",
    });

    return res.status(200).json({
      success: true,
      message: `Document ${verificationStatus}`,
      data: { document: doc },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

export {
  getMyDocuments,
  uploadDocument,
  downloadDocument,
  deleteMyDocument,
  adminGetPendingDocuments,
  adminVerifyDocument,
};
