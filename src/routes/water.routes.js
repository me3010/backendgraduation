import express from "express";
import {
	addOrUpdateWater,
	deleteWaterLog,
	getAllWaterLogs,
	getMyWaterLogs,
} from "../controllers/water.controller.js";
import {
	authenticate,
	authorize,
} from "../middlewares/authentecation.middleware.js";
import { cache } from "../middlewares/cache.middleware.js";
import { clearCache } from "../middlewares/clearCache.js";
import { withLock } from "./../middlewares/lock.middleware.js";
import validate from "../middlewares/validation.middleware.js";
import objectIdSchema from "../validation/id.schema.js";
import { createWaterSchema } from "../validation/water.schema.js";

const router = express.Router();

router.use(authenticate);

// http://localhost:3000/api/v1/water/my-logs
router.get("/my-logs", cache(180), getMyWaterLogs);

router.get("/all", authorize("admin"), cache(180), getAllWaterLogs);
router.post(
	"/add",
	validate(createWaterSchema),
	withLock((req) => {
		const dayKey = req.body?.date || "today";
		return `lock:water:${req.user._id}:${dayKey}`;
	}),
	clearCache("/api/v1/water/my-logs"),
	addOrUpdateWater,
);

// http://localhost:3000/api/v1/water/6aa73645fc10839d57d4b55a
router.delete(
	"/:id",
	validate(objectIdSchema, "params"),
	clearCache("/api/v1/water/my-logs"),
	deleteWaterLog,
);

export default router;
