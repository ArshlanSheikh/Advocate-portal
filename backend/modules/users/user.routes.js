import express from "express";
import {
  getAllUsers,
  getUserById,
  updateUserStatus,
  updateUserRole,
   updateUserDetails,
} from "./user.controller.js";
import { authenticate, requirePermission } from "../auth/auth.middleware.js";

const router = express.Router();




router.get("/", authenticate, requirePermission("user:read_all"), getAllUsers);
router.get("/:id", authenticate, requirePermission("user:read_all"), getUserById);
router.patch("/:id/status", authenticate, requirePermission("user:manage_status"), updateUserStatus);
router.patch("/:id/role", authenticate, requirePermission("user:manage_roles"), updateUserRole);




// router.put(
//   "/:id",
//   authenticate,
//   requirePermission("profile:manage_all"),
//   updateUserDetails
// );

router.put(
  "/:id",
  authenticate,
  requirePermission("profile:manage_all"),
  updateUserDetails
);






export default router;
