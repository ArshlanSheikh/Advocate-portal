import express from "express";
import { getPublicDirectory, getPublicUserById } from "./public.controller.js";

const router = express.Router();

router.get("/directory", getPublicDirectory);
router.get("/directory/:id", getPublicUserById);

export default router;
