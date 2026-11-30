import express from "express";

import {
	addFood,
	deleteFood,
	getFoodById,
	getFoods,
	updateFood,
	getMyFood,
	deleteAllFoods,
} from "../controllers/food.controller.js";
import {
	authenticate,
	authorize,
} from "../middlewares/authentecation.middleware.js";
import upload, {
	validateImageBuffer,
} from "../middlewares/upload.middleware.js";
import validate from "../middlewares/validation.middleware.js";
import {
	createFoodSchema,
	updateFoodSchema,
} from "../validation/food.schema.js";
import { cache } from "../middlewares/cache.middleware.js";
import { clearCache } from "../middlewares/clearCache.js";
import objectIdSchema from "../validation/id.schema.js";
import { withLock } from "../middlewares/lock.middleware.js";

const router = express.Router();
router.use(authenticate);

// http://localhost:3000/api/v1/foods/all
router.get("/all", authorize("admin"), cache(300), getFoods);

// http://localhost:3000/api/v1/foods/my-food
router.get("/my-food", getMyFood);

// http://localhost:3000/api/v1/foods/add
router.post(
	"/add",
	upload.single("avatar"),
	validateImageBuffer,
	validate(createFoodSchema),
	withLock((req) => {
		const foodSlug = (req.body?.name || "new")
			.trim()
			.toLowerCase()
			.replace(/\s+/g, "_");
		return `lock:food:add:${req.user._id}:${foodSlug}`;
	}),
	clearCache("/api/v1/foods/all"),
	addFood,
);

router.delete(
	"/delete-all",
	authorize("admin"),
	clearCache("/api/v1/foods/all"),
	deleteAllFoods,
);

// http://localhost:3000/api/v1/foods/6aa73645fc10839d57d4b55a
router.get(
	"/:id",
	authorize("admin"),
	validate(objectIdSchema, "params"),
	cache(300),
	getFoodById,
);

router.patch(
	"/:id",
	validate(objectIdSchema, "params"),
	upload.single("avatar"),
	validateImageBuffer,
	validate(updateFoodSchema),
	withLock((req) => `lock:food:update:${req.params.id}`),
	clearCache("/api/v1/foods/all"),
	updateFood,
);

router.delete(
	"/:id",
	validate(objectIdSchema, "params"),
	clearCache("/api/v1/foods/all"),
	deleteFood,
);

export default router;
