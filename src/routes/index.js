import express from "express";
import authRoutes from "./auth.routes.js";
import userRoutes from "./user.routes.js";

import waterRoutes from "./water.routes.js";
import recipeRoutes from "./recipe.routes.js";

import foodRoutes from "./food.routes.js";
import aiRoutes from "./ai.routes.js";
import progressRoutes from "./progress.routes.js";

import { HTTP_STATUS } from "../config/constants.js";
const router = express.Router();

router.get("/health", (_req, res) =>
	res.status(HTTP_STATUS.OK).send({
		status: "OK",
		timestamp: new Date().toISOString(),
	}),
);

router.use("/progress", progressRoutes);

router.use("/auth", authRoutes);
router.use("/water", waterRoutes);
router.use("/users", userRoutes);
router.use("/recipes", recipeRoutes);
router.use("/ai", aiRoutes);

router.use("/foods", foodRoutes);

export default router;
