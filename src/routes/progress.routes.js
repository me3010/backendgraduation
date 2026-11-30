import { Router } from "express";
import {
	upsertProgress,
	getProgressHistory,
	getAllProgress,
	getTodayProgress,
	deleteProgress,
	deleteAllProgress,
} from "../controllers/progress.controller.js";
import {
	authenticate,
	authorize,
} from "../middlewares/authentecation.middleware.js";
import upload, {
	validateImageBuffer,
} from "../middlewares/upload.middleware.js";
import validate from "../middlewares/validation.middleware.js";
import { createProgressSchema } from "../validation/progress.schema.js";
import objectIdSchema from "../validation/id.schema.js";
import { clearCache } from "../middlewares/clearCache.js";
import { cache } from "../middlewares/cache.middleware.js";
import { withLock } from "../middlewares/lock.middleware.js";

const router = Router();

router.use(authenticate);

// http://localhost:3000/api/v1/progress/all
router.get("/all", authorize("admin"), cache(300), getAllProgress);

// http://localhost:3000/api/v1/progress
router.get("/my", cache(300), getProgressHistory);

// http://localhost:3000/api/v1/progress/today
router.get("/today", cache(300), getTodayProgress);

// http://localhost:3000/api/v1/progress
router.post(
	"/",
	upload.array("photos", 5),
	validateImageBuffer,
	validate(createProgressSchema),
	withLock((req) => {
		const dayKey = req.body?.date || "today";
		return `lock:progress:${req.user._id}:${dayKey}`;
	}),
	clearCache("/api/v1/progress"),
	upsertProgress,
);

// http://localhost:3000/api/v1/progress/delete-all
router.delete(
	"/delete-all",
	authorize("admin"),
	clearCache("/api/v1/progress"),
	deleteAllProgress,
);

// http://localhost:3000/api/v1/progress/:id
router.delete(
	"/:id",
	validate(objectIdSchema, "params"),
	clearCache("/api/v1/progress"),
	deleteProgress,
);

export default router;
