import express from "express";

import {
	addRecipe,
	deleteAllRecipes,
	deleteRecipe,
	getMyFavorites,
	getMyRecipes,
	getPublicRecipes,
	getRecipeById,
	getRecipes,
	toggleFavorite,
	updateRecipe,
} from "../controllers/recipe.controller.js";
import {
	authenticate,
	authorize,
} from "../middlewares/authentecation.middleware.js";
import { cache } from "../middlewares/cache.middleware.js";
import { clearCache } from "../middlewares/clearCache.js";
import { withLock } from "../middlewares/lock.middleware.js";
import upload, {
	validateImageBuffer,
} from "../middlewares/upload.middleware.js";
import validate from "../middlewares/validation.middleware.js";
import objectIdSchema from "../validation/id.schema.js";
import {
	createRecipeSchema,
	updateRecipeSchema,
} from "../validation/recipe.schema.js";

const router = express.Router();
router.use(authenticate);

// http://localhost:3000/api/v1/recipes/public
router.get("/public", cache(300), getPublicRecipes);

// http://localhost:3000/api/v1/recipes/all
router.get("/all", authorize("admin"), cache(300), getRecipes);

// http://localhost:3000/api/v1/recipes/my-recipes
router.get("/my-recipes", getMyRecipes);

// http://localhost:3000/api/v1/recipes/favorites/my-list
router.get("/favorites/my-list", cache(300), getMyFavorites);

// http://localhost:3000/api/v1/recipes/add
router.post(
	"/add",
	upload.single("avatar"),
	validateImageBuffer,
	validate(createRecipeSchema),
	withLock((req) => {
		const slug = (req.body?.name || "new")
			.trim()
			.toLowerCase()
			.replace(/\s+/g, "_");
		return `lock:recipe:add:${req.user._id}:${slug}`;
	}),
	clearCache("/api/v1/recipes/all"),
	addRecipe,
);

router.delete(
	"/delete-all",
	authorize("admin"),
	clearCache("/api/v1/recipes/all"),
	deleteAllRecipes,
);

// http://localhost:3000/api/v1/recipes/6aa73645fc10839d57d4b55a
router.get(
	"/:id",
	authorize("admin"),
	validate(objectIdSchema, "params"),
	cache(300),
	getRecipeById,
);

router.patch(
	"/:id",
	validate(objectIdSchema, "params"),
	upload.single("avatar"),
	validateImageBuffer,
	validate(updateRecipeSchema),
	withLock((req) => `lock:recipe:update:${req.params.id}`),
	clearCache("/api/v1/recipes/all"),
	updateRecipe,
);

router.delete(
	"/:id",
	validate(objectIdSchema, "params"),
	clearCache("/api/v1/recipes/all"),
	deleteRecipe,
);

router.post(
	"/:recipeId/favorite",
	validate(objectIdSchema, "params"),
	toggleFavorite,
);

export default router;
