import GalleryItem from "./gallery.model.js";

const getPublicGallery = async (req, res, next) => {
  try {
    const category = String(req.query.category || "").trim();
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 24));
    const filter = { isPublished: true };
    if (category && category !== "all") filter.category = category;

    const items = await GalleryItem.find(filter).sort({ displayOrder: 1, createdAt: -1 }).limit(limit).lean();
    return res.status(200).json({
      success: true,
      message: "Gallery items retrieved",
      data: { items, total: items.length },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const adminGetAllGallery = async (_req, res, next) => {
  try {
    const items = await GalleryItem.find().sort({ displayOrder: 1, createdAt: -1 }).lean();
    return res.status(200).json({
      success: true,
      message: "All gallery items retrieved",
      data: { items },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const createGalleryItem = async (req, res, next) => {
  try {
    const { title, category, caption, collageSpanHint, isPublished, displayOrder, imageUrl } = req.body || {};
    const resolvedUrl = req.file ? `/uploads/public/gallery/${req.file.filename}` : imageUrl;

    if (!title || !resolvedUrl) {
      return res.status(400).json({
        success: false,
        message: "Title and image are required",
        data: null,
        error: ["title", "image"],
      });
    }

    const item = await GalleryItem.create({
      title: String(title).trim(),
      category: category || "gathering",
      imageUrl: String(resolvedUrl).trim(),
      caption: String(caption || title).trim(),
      collageSpanHint: collageSpanHint || "c-2",
      isPublished: isPublished !== undefined ? Boolean(isPublished) : true,
      displayOrder: Number(displayOrder || 1),
    });

    return res.status(201).json({
      success: true,
      message: "Gallery item created",
      data: { item },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const updateGalleryItem = async (req, res, next) => {
  try {
    const updates = { ...req.body };
    if (req.file) updates.imageUrl = `/uploads/public/gallery/${req.file.filename}`;

    const item = await GalleryItem.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!item) {
      return res.status(404).json({
        success: false,
        message: "Gallery item not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Gallery item updated",
      data: { item },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const deleteGalleryItem = async (req, res, next) => {
  try {
    const item = await GalleryItem.findByIdAndDelete(req.params.id);
    if (!item) {
      return res.status(404).json({
        success: false,
        message: "Gallery item not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Gallery item deleted",
      data: null,
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

export {
  getPublicGallery,
  adminGetAllGallery,
  createGalleryItem,
  updateGalleryItem,
  deleteGalleryItem,
};
