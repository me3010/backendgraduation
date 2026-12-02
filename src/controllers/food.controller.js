import AsyncHandler from "express-async-handler";
import { HTTP_STATUS } from "../config/constants.js";
import environment from "../config/environment.js";
import { getCursorPagination } from "../middlewares/Pagination.middleware.js";
import { Food } from "../models/index.js";
import { ApiResponse } from "../services/ApiResponse.js";
import { AppError } from "../services/appError.js";
import {
	deleteImages,
	getPublicId,
	uploadImages,
} from "../services/cloudinary.js";

export const addFood = AsyncHandler(async (req, res) => {
	const {
		image: imageUrlFromJson,
		createdBy: _ignoredCreatedBy,
		...foodData
	} = req.body;

	const isAdmin = req.user.role === "admin";
	const isCustom = !isAdmin || foodData.isCustom === true;
	const createdBy = isCustom ? req.user._id : null;

	const duplicateQuery = isCustom
		? { name: foodData.name, isCustom: true, createdBy }
		: { name: foodData.name, isCustom: false };

	const exists = await Food.findOne(duplicateQuery).lean().exec();
	if (exists) {
		throw new AppError("Food already exists.", HTTP_STATUS.CONFLICT);
	}

	let finalImageUrl;

	if (environment.isDevelopment && imageUrlFromJson !== undefined) {
		finalImageUrl = imageUrlFromJson || "";
	} else if (req.file) {
		const uploaded = await uploadImages([req.file.buffer], "food_images");
		if (uploaded?.[0]) finalImageUrl = uploaded[0].url;
	}

	const food = await Food.create({
		...foodData,
		isCustom,
		createdBy,
		...(finalImageUrl !== undefined && { image: finalImageUrl }),
	});

	res
		.status(HTTP_STATUS.CREATED)
		.send(ApiResponse("Food created successfully.", food));
});

////////////////////////////////////////////////////
export const getFoods = AsyncHandler(async (req, res) => {
	const result = await getCursorPagination(Food, req.query, {
		searchFields: ["name", "category"],
		allowedFilters: ["category", "isCustom"],
		rangeFilters: ["calories", "protein", "carbs", "fats"],
	});

	if (!result.data || result.data.length === 0) {
		throw new AppError("No foods found in the system.", HTTP_STATUS.NOT_FOUND);
	}

	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("Foods retrieved successfully.", result));
});

////////////////////////////////////////////
export const getFoodById = AsyncHandler(async (req, res) => {
	const food = await Food.findById(req.params.id).lean().exec();
	if (!food) throw new AppError("Food not found.", HTTP_STATUS.NOT_FOUND);

	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("Food retrieved successfully.", food));
});
///////////////////////////////////////////////////
export const updateFood = AsyncHandler(async (req, res) => {
	const { id } = req.params;
	const food = await Food.findById(id).exec();

	if (!food) throw new AppError("Food not found.", HTTP_STATUS.NOT_FOUND);

	const isAdmin = req.user.role === "admin";
	const isOwner =
		food.createdBy && food.createdBy.toString() === req.user._id.toString();

	if (!isAdmin && !isOwner) {
		throw new AppError(
			"Not authorized to update this food.",
			HTTP_STATUS.FORBIDDEN,
		);
	}

	const allowedUpdates = [
		"name",
		"calories",
		"protein",
		"carbs",
		"fats",
		"fiber",
		"sugar",
		"sodium",
		"potassium",
		"cholesterol",
		"servingSize",
		"servingUnit",
		"altMeasures",
		"category",
		"mealTypes",
		"image",
	];

	allowedUpdates.forEach((field) => {
		if (req.body[field] !== undefined) {
			food[field] = req.body[field];
		}
	});

	if (isAdmin) {
		if (req.body.isCustom !== undefined) {
			food.isCustom = req.body.isCustom;
			if (req.body.isCustom && !food.createdBy) {
				food.createdBy = req.user._id;
			}
		}

		if (req.body.isVerified !== undefined) {
			food.isVerified = req.body.isVerified;
		}
	}

	if (environment.isDevelopment && req.body.image !== undefined) {
		food.image = req.body.image || "";
	} else if (req.file) {
		const oldId = getPublicId(food.image);
		if (oldId) await deleteImages([oldId]).catch(() => {});

		const uploaded = await uploadImages([req.file.buffer], "food_images");
		if (uploaded?.[0]) food.image = uploaded[0].url;
	}

	await food.save();

	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("Food updated successfully.", food));
});
/////////////////////////////////
export const deleteFood = AsyncHandler(async (req, res) => {
	const food = await Food.findById(req.params.id).lean().exec();
	if (!food) throw new AppError("Food not found.", HTTP_STATUS.NOT_FOUND);

	const isAdmin = req.user.role === "admin";
	const isOwner =
		food.createdBy && food.createdBy.toString() === req.user._id.toString();

	if (!isAdmin && !isOwner) {
		throw new AppError(
			"Not authorized to delete this food.",
			HTTP_STATUS.FORBIDDEN,
		);
	}

	if (food.image) {
		const oldId = getPublicId(food.image);
		if (oldId) await deleteImages([oldId]).catch(() => {});
	}

	await Food.findByIdAndDelete(req.params.id).exec();

	res.status(HTTP_STATUS.OK).send(ApiResponse("Food deleted successfully."));
});
//////////////////////////////////
export const deleteAllFoods = AsyncHandler(async (_, res) => {
	const result = await Food.deleteMany({ isCustom: false });

	res
		.status(HTTP_STATUS.OK)
		.send(
			result.deletedCount > 0
				? ApiResponse(
						`Successfully deleted ${result.deletedCount} system foods.`,
					)
				: ApiResponse("No system foods found to delete."),
		);
});
///////////////////////////////////////
export const getMyFood = AsyncHandler(async (req, res) => {
	const userId = req.user._id;

	const result = await getCursorPagination(Food, req.query, {
		baseQuery: { createdBy: userId, isCustom: true },
		searchFields: ["name", "category"],
		allowedFilters: ["category"],
		rangeFilters: ["calories", "protein", "carbs", "fats"],
	});

	if (!result.data || result.data.length === 0) {
		throw new AppError(
			"You have not added any custom foods yet.",
			HTTP_STATUS.NOT_FOUND,
		);
	}

	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("User custom foods retrieved successfully.", result));
});
