import CommitteeMember from "./committee.model.js";

const getPublicCommittee = async (req, res, next) => {
  try {
    const tenureMode = req.query.tenure === "previous" ? false : true;
    const members = await CommitteeMember.find({ isActive: true, isCurrentTenure: tenureMode })
      .sort({ displayOrder: 1 })
      .lean();

    const president = members.find((m) => m.designation === "President") || null;
    const officeBearers = members.filter((m) =>
      ["Vice President", "Secretary", "Joint Secretary", "Treasurer"].includes(m.designation)
    );
    const executiveMembers = members.filter((m) => m.designation === "Executive Member");

    return res.status(200).json({
      success: true,
      message: "Governing committee retrieved",
      data: {
        president,
        officeBearers,
        executiveMembers,
        all: members,
        tenure: president?.tenureLabel || "2026-2028",
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const adminGetAllCommittee = async (_req, res, next) => {
  try {
    const members = await CommitteeMember.find().sort({ isCurrentTenure: -1, displayOrder: 1 }).lean();
    return res.status(200).json({
      success: true,
      message: "All committee members retrieved",
      data: { members },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const createCommitteeMember = async (req, res, next) => {
  try {
    const { fullName, designation, tenureLabel, isCurrentTenure, shortBio, displayOrder, portraitUrl } = req.body || {};
    if (!fullName || !designation) {
      return res.status(400).json({
        success: false,
        message: "fullName and designation are required",
        data: null,
        error: ["fullName", "designation"],
      });
    }

    const member = await CommitteeMember.create({
      fullName: String(fullName).trim(),
      designation,
      tenureLabel: tenureLabel || "2026-2028",
      isCurrentTenure: isCurrentTenure !== undefined ? Boolean(isCurrentTenure) : true,
      portraitUrl: req.file ? `/uploads/public/committee/${req.file.filename}` : portraitUrl || "",
      shortBio: String(shortBio || "").trim(),
      displayOrder: Number(displayOrder || 1),
    });

    return res.status(201).json({
      success: true,
      message: "Committee member added",
      data: { member },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const updateCommitteeMember = async (req, res, next) => {
  try {
    const updates = { ...req.body };
    if (req.file) {
      updates.portraitUrl = `/uploads/public/committee/${req.file.filename}`;
    }

    const member = await CommitteeMember.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!member) {
      return res.status(404).json({
        success: false,
        message: "Committee member not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Committee member updated",
      data: { member },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const deleteCommitteeMember = async (req, res, next) => {
  try {
    const member = await CommitteeMember.findByIdAndDelete(req.params.id);
    if (!member) {
      return res.status(404).json({
        success: false,
        message: "Committee member not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Committee member deleted",
      data: null,
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

export {
  getPublicCommittee,
  adminGetAllCommittee,
  createCommitteeMember,
  updateCommitteeMember,
  deleteCommitteeMember,
};
