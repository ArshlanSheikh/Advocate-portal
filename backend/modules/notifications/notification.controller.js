import Notification from "./notification.model.js";

const getMyNotifications = async (req, res, next) => {
  try {
    const unreadOnly = req.query.unreadOnly === "true";
    const filter = { userId: req.user.id };
    if (unreadOnly) filter.isRead = false;

    const [notifications, unreadCount] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).limit(40).lean(),
      Notification.countDocuments({ userId: req.user.id, isRead: false }),
    ]);

    return res.status(200).json({
      success: true,
      message: "Notifications retrieved",
      data: { notifications, unreadCount },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const markNotificationRead = async (req, res, next) => {
  try {
    const notif = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true }
    );

    if (!notif) {
      return res.status(404).json({
        success: false,
        message: "Notification not found",
        data: null,
        error: "NOT_FOUND",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Notification marked as read",
      data: { notification: notif },
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

const markAllNotificationsRead = async (req, res, next) => {
  try {
    await Notification.updateMany(
      { userId: req.user.id, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );

    return res.status(200).json({
      success: true,
      message: "All notifications marked as read",
      data: null,
      error: null,
    });
  } catch (err) {
    next(err);
  }
};

export { getMyNotifications, markNotificationRead, markAllNotificationsRead };
