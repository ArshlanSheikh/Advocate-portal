import ContactEnquiry from "./contact.model.js";

const submitEnquiry = async (req, res, next) => {
  try {
    const { name, email, mobile, subject, message } = req.body || {};
    const missing = ["name", "email", "message"].filter(
      (f) => !req.body?.[f] || String(req.body[f]).trim() === ""
    );

    if (missing.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Name, email, and message are required",
        data: null,
        error: missing,
      });
    }

    const enquiry = await ContactEnquiry.create({
      name: String(name).trim(),
      email: String(email).trim().toLowerCase(),
      mobile: String(mobile || "").trim(),
      subject: String(subject || "General Enquiry").trim(),
      message: String(message).trim(),
    });

    return res.status(201).json({
      success: true,
      message: "Enquiry submitted successfully",
      data: { enquiryId: enquiry._id },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const adminGetEnquiries = async (req, res, next) => {
  try {
    const status = String(req.query.status || "all").trim();
    const filter = status === "all" ? {} : { status };
    const enquiries = await ContactEnquiry.find(filter).sort({ createdAt: -1 }).limit(100).lean();

    return res.status(200).json({
      success: true,
      message: "Enquiries retrieved",
      data: { enquiries },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const adminUpdateEnquiry = async (req, res, next) => {
  try {
    const { status, adminNotes } = req.body || {};
    if (status && !["new", "in_progress", "resolved"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid enquiry status",
        data: null,
        error: ["status"],
      });
    }

    const enquiry = await ContactEnquiry.findById(req.params.id);
    if (!enquiry) {
      return res.status(404).json({
        success: false,
        message: "Enquiry not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    if (status) enquiry.status = status;
    if (adminNotes !== undefined) enquiry.adminNotes = String(adminNotes).trim();
    if (status === "resolved") enquiry.resolvedBy = req.user.id;
    await enquiry.save();

    return res.status(200).json({
      success: true,
      message: "Enquiry updated",
      data: { enquiry },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

export { submitEnquiry, adminGetEnquiries, adminUpdateEnquiry };
