import Resource from "./resource.model.js";

const getPublicResources = async (_req, res, next) => {
  try {
    const resources = await Resource.find({ isVisible: true }).sort({ displayOrder: 1 }).lean();
    return res.status(200).json({
      success: true,
      message: "Official resources retrieved",
      data: { resources },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const adminGetAllResources = async (_req, res, next) => {
  try {
    const resources = await Resource.find().sort({ displayOrder: 1 }).lean();
    return res.status(200).json({
      success: true,
      message: "All resources retrieved",
      data: { resources },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const createResource = async (req, res, next) => {
  try {
    const { title, description, url, category, iconKey, isExternal, isVisible, displayOrder } = req.body || {};
    if (!title || !description || !url) {
      return res.status(400).json({
        success: false,
        message: "Title, description, and URL are required",
        data: null,
        error: ["title", "description", "url"],
      });
    }

    const resource = await Resource.create({
      title: String(title).trim(),
      description: String(description).trim(),
      url: String(url).trim(),
      category: category || "court",
      iconKey: iconKey || "scales",
      isExternal: isExternal !== undefined ? Boolean(isExternal) : true,
      isVisible: isVisible !== undefined ? Boolean(isVisible) : true,
      displayOrder: Number(displayOrder || 1),
    });

    return res.status(201).json({
      success: true,
      message: "Resource created",
      data: { resource },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const updateResource = async (req, res, next) => {
  try {
    const resource = await Resource.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!resource) {
      return res.status(404).json({
        success: false,
        message: "Resource not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Resource updated",
      data: { resource },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const deleteResource = async (req, res, next) => {
  try {
    const resource = await Resource.findByIdAndDelete(req.params.id);
    if (!resource) {
      return res.status(404).json({
        success: false,
        message: "Resource not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Resource deleted",
      data: null,
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

export { getPublicResources, adminGetAllResources, createResource, updateResource, deleteResource };
