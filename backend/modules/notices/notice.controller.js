import Notice from "./notice.model.js";
import { AuditLog } from "../admin/admin.model.js";

const buildSlug = (title) =>
  `${String(title)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")}-${Date.now().toString(36).slice(-4)}`;

const getPublicNotices = async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const category = String(req.query.category || "").trim();
    const search = String(req.query.search || "").trim();
    const priority = req.query.priority === "true";

    const filter = { status: "published" };
    if (category && category !== "all") filter.category = category;
    if (priority) filter.isPriority = true;
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: "i" } },
        { summary: { $regex: search, $options: "i" } },
        { referenceNumber: { $regex: search, $options: "i" } },
      ];
    }

    const [notices, total] = await Promise.all([
      Notice.find(filter)
        .sort({ isPriority: -1, publishedAt: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Notice.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      message: "Published notices retrieved",
      data: { notices, total, page, totalPages: Math.ceil(total / limit) || 1 },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const getPublicNoticeById = async (req, res, next) => {
  try {
    const notice = await Notice.findOne({ _id: req.params.id, status: "published" }).lean();
    if (!notice) {
      return res.status(404).json({
        success: false,
        message: "Notice not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Notice retrieved",
      data: { notice },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const adminGetAllNotices = async (req, res, next) => {
  try {
    const status = String(req.query.status || "all").trim();
    const filter = status === "all" ? {} : { status };
    const notices = await Notice.find(filter).sort({ createdAt: -1 }).limit(100).lean();

    return res.status(200).json({
      success: true,
      message: "Admin notices retrieved",
      data: { notices },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const createNotice = async (req, res, next) => {
  try {
    const incoming = req.body || {};
    const required = ["title", "summary", "content"];
    const missing = required.filter(
      (f) => incoming[f] === null || incoming[f] === undefined || String(incoming[f]).trim() === ""
    );
    if (missing.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Required notice fields are missing",
        data: null,
        error: missing,
      });
    }

    const status = ["draft", "published", "archived"].includes(incoming.status)
      ? incoming.status
      : "draft";

    const notice = await Notice.create({
      title: String(incoming.title).trim(),
      slug: buildSlug(incoming.title),
      referenceNumber: incoming.referenceNumber ? String(incoming.referenceNumber).trim() : undefined,
      category: incoming.category || "general",
      summary: String(incoming.summary).trim(),
      content: String(incoming.content).trim(),
      thumbnailUrl: incoming.thumbnailUrl || "",
      attachmentUrl: req.file ? `/uploads/public/notices/${req.file.filename}` : incoming.attachmentUrl || "",
      isPriority: incoming.isPriority === true || incoming.isPriority === "true",
      status,
      publishedAt: status === "published" ? new Date() : null,
      scheduledFor: incoming.scheduledFor ? new Date(incoming.scheduledFor) : null,
      createdBy: req.user.id,
    });

    await AuditLog.create({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: "NOTICE_CREATED",
      targetCollection: "notices",
      targetId: notice._id.toString(),
      changesSummary: { title: notice.title, status: notice.status },
      ipAddress: req.ip || "",
    });

    return res.status(201).json({
      success: true,
      message: "Notice created",
      data: { notice },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const updateNotice = async (req, res, next) => {
  try {
    const notice = await Notice.findById(req.params.id);
    if (!notice) {
      return res.status(404).json({
        success: false,
        message: "Notice not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    const fields = ["title", "referenceNumber", "category", "summary", "content", "thumbnailUrl", "isPriority", "status"];
    for (const f of fields) {
      if (req.body[f] !== undefined) notice[f] = req.body[f];
    }
    if (req.file) {
      notice.attachmentUrl = `/uploads/public/notices/${req.file.filename}`;
    }
    if (notice.status === "published" && !notice.publishedAt) {
      notice.publishedAt = new Date();
    }

    await notice.save();

    return res.status(200).json({
      success: true,
      message: "Notice updated",
      data: { notice },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const updateNoticeStatus = async (req, res, next) => {
  try {
    const { status } = req.body || {};
    if (!["draft", "published", "archived"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notice status",
        data: null,
        error: ["status"],
      });
    }

    const notice = await Notice.findById(req.params.id);
    if (!notice) {
      return res.status(404).json({
        success: false,
        message: "Notice not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    notice.status = status;
    if (status === "published" && !notice.publishedAt) {
      notice.publishedAt = new Date();
    }
    await notice.save();

    return res.status(200).json({
      success: true,
      message: `Notice ${status}`,
      data: { notice },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const deleteNotice = async (req, res, next) => {
  try {
    const notice = await Notice.findByIdAndDelete(req.params.id);
    if (!notice) {
      return res.status(404).json({
        success: false,
        message: "Notice not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    await AuditLog.create({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: "NOTICE_DELETED",
      targetCollection: "notices",
      targetId: req.params.id,
      changesSummary: { title: notice.title },
      ipAddress: req.ip || "",
    });

    return res.status(200).json({
      success: true,
      message: "Notice deleted",
      data: null,
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

export {
  getPublicNotices,
  getPublicNoticeById,
  adminGetAllNotices,
  createNotice,
  updateNotice,
  updateNoticeStatus,
  deleteNotice,
};
