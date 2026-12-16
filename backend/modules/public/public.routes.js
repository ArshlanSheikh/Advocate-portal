import express from "express";
import { getHomepageAggregate, getAboutPage } from "./public.controller.js";

const router = express.Router();

router.get("/homepage", getHomepageAggregate);
router.get("/about", getAboutPage);

export default router;
