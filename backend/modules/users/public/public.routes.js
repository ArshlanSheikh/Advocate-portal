import express from "express";
import {
  getHomepageAggregate,
  getAboutPage,
  getPublicDirectory,
  getPublicUserById,
} from "./public.controller.js";

const router = express.Router();

router.get("/homepage", getHomepageAggregate);
router.get("/about", getAboutPage);
router.get("/directory", getPublicDirectory);
router.get("/directory/:id", getPublicUserById);

export default router;
