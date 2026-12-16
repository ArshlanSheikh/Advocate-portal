import Event from "./event.model.js";

const getPublicEvents = async (req, res, next) => {
  try {
    const statusFilter = req.query.status;
    const now = new Date();
    const filter = { status: "published" };

    if (statusFilter === "upcoming") filter.eventDate = { $gte: now };
    if (statusFilter === "past") filter.eventDate = { $lt: now };

    const sortDir = statusFilter === "past" ? -1 : 1;
    const events = await Event.find(filter).sort({ eventDate: sortDir }).limit(30).lean();

    return res.status(200).json({
      success: true,
      message: "Events retrieved",
      data: { events },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const adminGetAllEvents = async (_req, res, next) => {
  try {
    const events = await Event.find().sort({ eventDate: -1 }).lean();
    return res.status(200).json({
      success: true,
      message: "All events retrieved",
      data: { events },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const createEvent = async (req, res, next) => {
  try {
    const { title, category, eventDate, timeLabel, venue, description, status } = req.body || {};
    if (!title || !eventDate || !description) {
      return res.status(400).json({
        success: false,
        message: "Title, eventDate, and description are required",
        data: null,
        error: ["title", "eventDate", "description"],
      });
    }

    const event = await Event.create({
      title: String(title).trim(),
      category: category || "Seminar",
      eventDate: new Date(eventDate),
      timeLabel: String(timeLabel || "").trim(),
      venue: String(venue || "Main Bar Hall").trim(),
      description: String(description).trim(),
      status: status || "published",
      createdBy: req.user.id,
    });

    return res.status(201).json({
      success: true,
      message: "Event created",
      data: { event },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const updateEvent = async (req, res, next) => {
  try {
    const event = await Event.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Event updated",
      data: { event },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const deleteEvent = async (req, res, next) => {
  try {
    const event = await Event.findByIdAndDelete(req.params.id);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Event deleted",
      data: null,
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

export { getPublicEvents, adminGetAllEvents, createEvent, updateEvent, deleteEvent };
