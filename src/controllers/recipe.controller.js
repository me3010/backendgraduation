import AsyncHandler from "express-async-handler";
import mongoose from "mongoose";
import { HTTP_STATUS } from "../config/constants.js";
import environment from "../config/environment.js";
import { getCursorPagination } from "../middlewares/Pagination.middleware.js";
import { Food, Recipe, User } from "../models/index.js";
import { ApiResponse } from "../services/ApiResponse.js";
import { AppError } from "../services/appError.js";
import {
	deleteImages,
	getPublicId,
	uploadImages,
} from "../services/cloudinary.js";

const toSafeNum = (val, fallback = 0) => {
	const num = Number(val);
	return Number.isFinite(num) ? num : fallback;
};

const getAmountInServingUnit = (item, foodItem) => {
	const unit = (item.unit || "").toLowerCase().trim();
	const baseUnit = (foodItem.servingUnit || "g").toLowerCase().trim();
	const amount = toSafeNum(item.amount, 0);

	if (amount <= 0) {
		throw new AppError(
			`Ingredient amount must be greater than 0 for "${foodItem.name}".`,
			HTTP_STATUS.BAD_REQUEST,
		);
	}

	if (unit === baseUnit) {
		return amount;
	}

	const alt = Array.isArray(foodItem.altMeasures)
		? foodItem.altMeasures.find(
				(m) => (m.unit || "").toLowerCase().trim() === unit,
			)
		: null;

	const eq = toSafeNum(alt?.equivalentInServingUnit, 0);
	if (alt && eq > 0) {
		return amount * eq;
	}

	throw new AppError(
		`Unit "${item.unit}" is not compatible with food "${foodItem.name}" (base unit: "${baseUnit}").`,
		HTTP_STATUS.BAD_REQUEST,
	);
};

const calculateRecipeNutrients = async (ingredients) => {
	if (!ingredients || ingredients.length === 0) {
		return {
			totalCalories: 0,
			totalProtein: 0,
			totalCarbs: 0,
			totalFats: 0,
			totalFiber: 0,
			totalSugar: 0,
			totalSodium: 0,
			totalPotassium: 0,
			totalCholesterol: 0,
		};
	}

	const nutrientsList = await Promise.all(
		ingredients.map(async (item) => {
			if (!mongoose.Types.ObjectId.isValid(item.food)) {
				throw new AppError(
					`Invalid food ID format: ${item.food}`,
					HTTP_STATUS.BAD_REQUEST,
				);
			}

			const foodItem = await Food.findById(item.food).lean().exec();
			if (!foodItem) {
				throw new AppError(
					`Food item with id ${item.food} not found.`,
					HTTP_STATUS.NOT_FOUND,
				);
			}

			const servingSize = toSafeNum(foodItem.servingSize, 0);
			if (servingSize <= 0) {
				throw new AppError(
					`Invalid servingSize for food "${foodItem.name}".`,
					HTTP_STATUS.BAD_REQUEST,
				);
			}

			const amountInServingUnit = getAmountInServingUnit(item, foodItem);
			const ratio = amountInServingUnit / servingSize;

			return {
				calories: toSafeNum(foodItem.calories, 0) * ratio,
				protein: toSafeNum(foodItem.protein, 0) * ratio,
				carbs: toSafeNum(foodItem.carbs, 0) * ratio,
				fats: toSafeNum(foodItem.fats, 0) * ratio,
				fiber: toSafeNum(foodItem.fiber, 0) * ratio,
				sugar: toSafeNum(foodItem.sugar, 0) * ratio,
				sodium: toSafeNum(foodItem.sodium, 0) * ratio,
				potassium: toSafeNum(foodItem.potassium, 0) * ratio,
				cholesterol: toSafeNum(foodItem.cholesterol, 0) * ratio,
			};
		}),
	);

	const totals = nutrientsList.reduce(
		(acc, curr) => ({
			totalCalories: acc.totalCalories + curr.calories,
			totalProtein: acc.totalProtein + curr.protein,
			totalCarbs: acc.totalCarbs + curr.carbs,
			totalFats: acc.totalFats + curr.fats,
			totalFiber: acc.totalFiber + curr.fiber,
			totalSugar: acc.totalSugar + curr.sugar,
			totalSodium: acc.totalSodium + curr.sodium,
			totalPotassium: acc.totalPotassium + curr.potassium,
			totalCholesterol: acc.totalCholesterol + curr.cholesterol,
		}),
		{
			totalCalories: 0,
			totalProtein: 0,
			totalCarbs: 0,
			totalFats: 0,
			totalFiber: 0,
			totalSugar: 0,
			totalSodium: 0,
			totalPotassium: 0,
			totalCholesterol: 0,
		},
	);

	return Object.fromEntries(
		Object.entries(totals).map(([key, val]) => [
			key,
			Math.max(0, Math.round(toSafeNum(val, 0) * 10) / 10),
		]),
	);
};

export const addRecipe = AsyncHandler(async (req, res) => {
	const { image: imageUrlFromJson, ingredients, ...recipeData } = req.body;

	const isAdmin = req.user.role === "admin";
	const isCustom = !isAdmin || recipeData.isCustom === true;
	const createdBy = isCustom ? req.user._id : null;

	const duplicateQuery = isCustom
		? { name: recipeData.name, isCustom: true, createdBy }
		: { name: recipeData.name, isCustom: false };

	const exists = await Recipe.findOne(duplicateQuery).lean().exec();
	if (exists) {
		throw new AppError("Recipe already exists.", HTTP_STATUS.CONFLICT);
	}

	const nutrients = await calculateRecipeNutrients(ingredients);

	let finalImageUrl;

	if (environment.isDevelopment && imageUrlFromJson !== undefined) {
		finalImageUrl = imageUrlFromJson || "";
	} else if (req.file) {
		const uploaded = await uploadImages([req.file.buffer], "recipe_images");
		if (uploaded?.[0]) finalImageUrl = uploaded[0].url;
	}

	const recipe = await Recipe.create({
		...recipeData,
		ingredients,
		...nutrients,
		isCustom,
		createdBy,
		...(finalImageUrl !== undefined && { image: finalImageUrl }),
	});

	res
		.status(HTTP_STATUS.CREATED)
		.send(ApiResponse("Recipe created successfully.", recipe));
});

export const getPublicRecipes = AsyncHandler(async (req, res) => {
	const result = await getCursorPagination(Recipe, req.query, {
		baseQuery: { isCustom: false },
		searchFields: ["name", "category"],
		allowedFilters: ["category"],
		rangeFilters: ["totalCalories", "totalProtein", "totalCarbs", "totalFats"],
		populate: {
			path: "ingredients.food",
			select:
				"name calories protein carbs fats servingSize servingUnit altMeasures",
		},
	});

	if (!result.data || result.data.length === 0) {
		throw new AppError("No public recipes available.", HTTP_STATUS.NOT_FOUND);
	}

	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("Public recipes retrieved successfully.", result));
});

export const getRecipes = AsyncHandler(async (req, res) => {
	const result = await getCursorPagination(Recipe, req.query, {
		searchFields: ["name", "category"],
		allowedFilters: ["category", "isCustom"],
		rangeFilters: ["totalCalories", "totalProtein", "totalCarbs", "totalFats"],
		populate: {
			path: "ingredients.food",
			select:
				"name calories protein carbs fats servingSize servingUnit altMeasures",
		},
	});

	if (!result.data || result.data.length === 0) {
		throw new AppError(
			"No recipes found in the system.",
			HTTP_STATUS.NOT_FOUND,
		);
	}

	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("Recipes retrieved successfully.", result));
});

export const getRecipeById = AsyncHandler(async (req, res) => {
	const recipe = await Recipe.findById(req.params.id)
		.populate(
			"ingredients.food",
			"name calories protein carbs fats servingSize servingUnit altMeasures",
		)
		.lean()
		.exec();

	if (!recipe) throw new AppError("Recipe not found.", HTTP_STATUS.NOT_FOUND);

	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("Recipe retrieved successfully.", recipe));
});

export const updateRecipe = AsyncHandler(async (req, res) => {
	const { id } = req.params;
	const recipe = await Recipe.findById(id).exec();

	if (!recipe) throw new AppError("Recipe not found.", HTTP_STATUS.NOT_FOUND);

	const isAdmin = req.user.role === "admin";
	const isOwner =
		recipe.createdBy && recipe.createdBy.toString() === req.user._id.toString();

	if (!isAdmin && !isOwner) {
		throw new AppError(
			"Not authorized to update this recipe.",
			HTTP_STATUS.FORBIDDEN,
		);
	}

	const allowedUpdates = [
		"name",
		"description",
		"ingredients",
		"servings",
		"prepTime",
		"cookTime",
		"instructions",
		"category",
		"image",
	];

	allowedUpdates.forEach((field) => {
		if (req.body[field] !== undefined) {
			recipe[field] = req.body[field];
		}
	});

	if (req.body.ingredients) {
		const nutrients = await calculateRecipeNutrients(req.body.ingredients);
		Object.assign(recipe, nutrients);
	}

	if (isAdmin && req.body.isCustom !== undefined) {
		recipe.isCustom = req.body.isCustom;
		if (req.body.isCustom && !recipe.createdBy) {
			recipe.createdBy = req.user._id;
		}
	}

	if (environment.isDevelopment && req.body.image !== undefined) {
		recipe.image = req.body.image || "";
	} else if (req.file) {
		const oldId = getPublicId(recipe.image);
		if (oldId) await deleteImages([oldId]).catch(() => {});

		const uploaded = await uploadImages([req.file.buffer], "recipe_images");
		if (uploaded?.[0]) recipe.image = uploaded[0].url;
	}

	await recipe.save();

	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("Recipe updated successfully.", recipe));
});

export const deleteRecipe = AsyncHandler(async (req, res, next) => {
	const session = await mongoose.startSession();
	session.startTransaction();

	try {
		const recipe = await Recipe.findById(req.params.id)
			.session(session)
			.lean()
			.exec();
		if (!recipe) throw new AppError("Recipe not found.", HTTP_STATUS.NOT_FOUND);

		const isAdmin = req.user.role === "admin";
		const isOwner =
			recipe.createdBy &&
			recipe.createdBy.toString() === req.user._id.toString();

		if (!isAdmin && !isOwner) {
			throw new AppError(
				"Not authorized to delete this recipe.",
				HTTP_STATUS.FORBIDDEN,
			);
		}

		if (recipe.image) {
			const oldId = getPublicId(recipe.image);
			if (oldId) await deleteImages([oldId]).catch(() => {});
		}

		await Recipe.findByIdAndDelete(req.params.id).session(session).exec();

		await session.commitTransaction();
		session.endSession();

		res
			.status(HTTP_STATUS.OK)
			.send(ApiResponse("Recipe deleted successfully."));
	} catch (error) {
		await session.abortTransaction();
		session.endSession();
		next(error);
	}
});

export const deleteAllRecipes = AsyncHandler(async (_, res) => {
	const result = await Recipe.deleteMany({ isCustom: false });

	res
		.status(HTTP_STATUS.OK)
		.send(
			result.deletedCount > 0
				? ApiResponse(
						`Successfully deleted ${result.deletedCount} system recipes.`,
					)
				: ApiResponse("No system recipes found to delete."),
		);
});

export const getMyRecipes = AsyncHandler(async (req, res) => {
	const userId = req.user._id;

	const result = await getCursorPagination(Recipe, req.query, {
		baseQuery: { createdBy: userId, isCustom: true },
		searchFields: ["name", "category"],
		allowedFilters: ["category"],
		rangeFilters: ["totalCalories", "totalProtein", "totalCarbs", "totalFats"],
		populate: {
			path: "ingredients.food",
			select:
				"name calories protein carbs fats servingSize servingUnit altMeasures",
		},
	});

	if (!result.data || result.data.length === 0) {
		throw new AppError(
			"You have not added any custom recipes yet.",
			HTTP_STATUS.NOT_FOUND,
		);
	}

	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("User custom recipes retrieved successfully.", result));
});

export const toggleFavorite = AsyncHandler(async (req, res) => {
	const userId = req.user._id;
	const { recipeId } = req.params;

	const recipe = await Recipe.findById(recipeId).select("_id").lean().exec();
	if (!recipe) {
		throw new AppError("Recipe not found.", HTTP_STATUS.NOT_FOUND);
	}

	const userCheck = await User.findOne({ _id: userId, favorites: recipeId })
		.select("_id")
		.lean()
		.exec();
	const isFavorite = !!userCheck;

	const updateOperation = isFavorite
		? { $pull: { favorites: recipeId } }
		: { $addToSet: { favorites: recipeId } };

	const updatedUser = await User.findByIdAndUpdate(userId, updateOperation, {
		new: true,
	})
		.select("favorites")
		.lean()
		.exec();

	res.status(HTTP_STATUS.OK).send(
		ApiResponse(
			isFavorite
				? "Recipe removed from favorites successfully."
				: "Recipe added to favorites successfully.",
			{
				isFavorite: !isFavorite,
				favorites: updatedUser.favorites,
			},
		),
	);
});

export const getMyFavorites = AsyncHandler(async (req, res) => {
	const userId = req.user._id;

	const user = await User.findById(userId).select("favorites").lean().exec();

	if (!user?.favorites || user.favorites.length === 0) {
		throw new AppError(
			"You have no favorite recipes yet.",
			HTTP_STATUS.NOT_FOUND,
		);
	}

	const result = await getCursorPagination(Recipe, req.query, {
		baseQuery: { _id: { $in: user.favorites } },
		searchFields: ["name", "category"],
		allowedFilters: ["category"],
		rangeFilters: ["totalCalories", "totalProtein", "totalCarbs", "totalFats"],
		populate: {
			path: "ingredients.food",
			select:
				"name calories protein carbs fats servingSize servingUnit altMeasures",
		},
	});

	if (!result.data || result.data.length === 0) {
		throw new AppError(
			"No favorite recipes match your filters.",
			HTTP_STATUS.NOT_FOUND,
		);
	}

	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("Favorite recipes retrieved successfully.", result));
});
