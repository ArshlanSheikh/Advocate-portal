import express from "express";
import {
  getPublicEvents,
  adminGetAllEvents,
  createEvent,
  updateEvent,
  deleteEvent,
} from "./event.controller.js";
import { authenticate, requirePermission } from "../auth/auth.middleware.js";

const router = express.Router();

router.get("/", getPublicEvents);
router.get("/admin/all", authenticate, requirePermission("event:manage"), adminGetAllEvents);
router.post("/", authenticate, requirePermission("event:manage"), createEvent);
router.put("/:id", authenticate, requirePermission("event:manage"), updateEvent);
router.delete("/:id", authenticate, requirePermission("event:manage"), deleteEvent);

export default router;
