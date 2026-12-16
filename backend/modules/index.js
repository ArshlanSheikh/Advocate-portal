import express from "express";

import authRoutes from "./auth/auth.routes.js";
import userRoutes from "./users/user.routes.js";
import memberRoutes from "./members/member.routes.js";
import membershipRoutes from "./memberships/membership.routes.js";
import paymentRoutes from "./payments/payment.routes.js";
import documentRoutes from "./documents/document.routes.js";
import noticeRoutes from "./notices/notice.routes.js";
import resourceRoutes from "./resources/resource.routes.js";
import committeeRoutes from "./committee/committee.routes.js";
import galleryRoutes from "./gallery/gallery.routes.js";
import eventRoutes from "./events/event.routes.js";
import notificationRoutes from "./notifications/notification.routes.js";
import contactRoutes from "./contacts/contact.routes.js";
import adminRoutes from "./admin/admin.routes.js";
import publicRoutes from "./public/public.routes.js";

const router = express.Router();

router.get("/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Bar Association Management API is healthy",
    data: { timestamp: new Date().toISOString() },
    error: null,
  });
});

router.use("/public", publicRoutes);
router.use("/auth", authRoutes);
router.use("/users", userRoutes);
router.use("/members", memberRoutes);
router.use("/memberships", membershipRoutes);
router.use("/payments", paymentRoutes);
router.use("/documents", documentRoutes);
router.use("/notices", noticeRoutes);
router.use("/resources", resourceRoutes);
router.use("/committee", committeeRoutes);
router.use("/gallery", galleryRoutes);
router.use("/events", eventRoutes);
router.use("/notifications", notificationRoutes);
router.use("/contacts", contactRoutes);
router.use("/admin", adminRoutes);

export default router;
