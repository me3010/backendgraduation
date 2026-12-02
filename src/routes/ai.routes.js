import { Router } from "express";
import {
	aiChatQuery,
	analyzeMealImage,
	getAiFoods,
	getAiPersonalizedNutritionPlan,
	getAiPlates,
	recalculateMealItem,
	regenerateAiPlan,
} from "../controllers/ai.controller.js";
import { authenticate } from "../middlewares/authentecation.middleware.js";
import { withLock } from "../middlewares/lock.middleware.js";
import upload, {
	validateImageBuffer,
} from "../middlewares/upload.middleware.js";

const router = Router();

router.use(authenticate);

router.get(
	"/personalized-plan",

	getAiPersonalizedNutritionPlan,
);

router.post(
	"/analyze-meal-image",
	withLock((req) => `ai:analyze-meal:${req.user._id}`, 60000),
	upload.single("image"),
	validateImageBuffer,

	analyzeMealImage,
);

router.post(
	"/recalculate",
	withLock((req) => `ai:recalculate:${req.user._id}`, 15000),
	recalculateMealItem,
);

router.get("/foods", getAiFoods);

router.get("/plates", getAiPlates);

router.post("/chat", aiChatQuery);

router.put(
	"/regenerate-plan",
	withLock((req) => `ai:regenerate-plan:${req.user._id}`, 60000),
	regenerateAiPlan,
);

export default router;
