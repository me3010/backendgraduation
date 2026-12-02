import AsyncHandler from "express-async-handler";
import { HTTP_STATUS } from "../config/constants.js";
import { Progress, User, Water } from "../models/index.js";
import { getCairoDateString } from "../models/water.model.js";
import { ApiResponse } from "../services/ApiResponse.js";
import {
	generateAiChatReply,
	generateAiNutritionPlan,
} from "../services/ai.service.js";
import { buildUserAiContext } from "../services/aiContext.service.js";
import {
	analyzePlateWithAiVision,
	getAiVisionPlates,
	recalculateItemWithAiVision,
	searchAiVisionFoods,
} from "../services/aiVision.service.js";
import { AppError } from "../services/appError.js";

const toSafeDecimal = (val, fallback = 0) => {
	const num = Number(val);
	return Number.isFinite(num) ? Math.round(num * 10) / 10 : fallback;
};

const getGuidanceMessage = (consumedCalories, dailyGoal) => {
	if (!dailyGoal || dailyGoal <= 0) return null;
	const ratio = consumedCalories / dailyGoal;
	if (ratio > 1) {
		return {
			code: "EXCEEDED_TARGET",
			message_en: "You have exceeded your daily calorie target.",
			message_ar: "لقد تجاوزت هدفك اليومي من السعرات الحرارية.",
		};
	}
	if (ratio >= 0.85) {
		return {
			code: "APPROACHING_TARGET",
			message_en: "You're approaching your daily target.",
			message_ar: "أنت تقترب من حد السعرات الحرارية اليومي.",
		};
	}
	return null;
};

export const getAiPersonalizedNutritionPlan = AsyncHandler(async (req, res) => {
	const userId = req.user._id;

	const userContextPayload = await buildUserAiContext(userId);
	const nutritionPlan = await generateAiNutritionPlan(userContextPayload);

	res
		.status(HTTP_STATUS.OK)
		.send(
			ApiResponse(
				"AI personalized nutrition plan generated successfully.",
				nutritionPlan,
			),
		);
});

export const analyzeMealImage = AsyncHandler(async (req, res) => {
	if (!req.file) {
		throw new AppError(
			"Please upload a meal image to analyze.",
			HTTP_STATUS.BAD_REQUEST,
		);
	}

	const userId = req.user._id;
	const { plate_id = "flat_large", fill_level, autoLog = "true" } = req.body;

	let visionResult;
	try {
		visionResult = await analyzePlateWithAiVision({
			fileBuffer: req.file.buffer,
			mimeType: req.file.mimetype,
			fileName: req.file.originalname,
			plateId: plate_id || "flat_large",
			fillLevel: fill_level,
		});
	} catch (err) {
		if (err.statusCode === 422) {
			return res.status(422).send({
				success: false,
				error: {
					code: err.code || "UNPROCESSABLE_IMAGE",
					message_en: err.message,
					message_ar: err.messageAr || "الصورة غير صالحة للتحليل.",
				},
			});
		}
		throw err;
	}

	const today = getCairoDateString();
	const [user, waterDoc] = await Promise.all([
		User.findById(userId).select("dailyCalorieGoal weight").lean(),
		Water.findOne({ user: userId, date: today }).select("amount").lean(),
	]);

	const dailyGoal =
		Number.isFinite(Number(user?.dailyCalorieGoal)) &&
		Number(user?.dailyCalorieGoal) > 0
			? Number(user.dailyCalorieGoal)
			: 2000;

	const mealCalories = Math.max(0, toSafeDecimal(visionResult?.total?.kcal, 0));
	const mealProtein = Math.max(
		0,
		toSafeDecimal(visionResult?.total?.protein_g, 0),
	);
	const mealCarbs = Math.max(0, toSafeDecimal(visionResult?.total?.carbs_g, 0));
	const mealFats = Math.max(0, toSafeDecimal(visionResult?.total?.fat_g, 0));
	const safeWeight =
		Number.isFinite(Number(user?.weight)) && Number(user?.weight) > 0
			? Number(user.weight)
			: 70;
	const safeWaterMl = Math.max(0, toSafeDecimal(waterDoc?.amount, 0));

	let updatedProgress;
	if (String(autoLog) !== "false") {
		updatedProgress = await Progress.findOneAndUpdate(
			{ user: userId, date: today },
			{
				$setOnInsert: {
					user: userId,
					weight: safeWeight,
					date: today,
					"dailyStats.waterMl": safeWaterMl,
				},
				$inc: {
					"dailyStats.calories": mealCalories,
					"dailyStats.protein": mealProtein,
					"dailyStats.carbs": mealCarbs,
					"dailyStats.fats": mealFats,
				},
			},
			{
				new: true,
				upsert: true,
				setDefaultsOnInsert: true,
				skipUserSync: true,
			},
		).lean();
	} else {
		updatedProgress = await Progress.findOne({
			user: userId,
			date: today,
		}).lean();
	}

	const totalConsumedToday = Math.max(
		0,
		toSafeDecimal(updatedProgress?.dailyStats?.calories, 0),
	);
	const remainingToday = Math.max(dailyGoal - totalConsumedToday, 0);
	const guidance = getGuidanceMessage(totalConsumedToday, dailyGoal);

	res.status(HTTP_STATUS.OK).send(
		ApiResponse("Meal image analyzed successfully.", {
			...visionResult,
			dailySummary: {
				dailyGoal,
				consumedToday: Math.round(totalConsumedToday),
				remainingToday: Math.round(remainingToday),
				guidance,
			},
		}),
	);
});

export const recalculateMealItem = AsyncHandler(async (req, res) => {
	const userId = req.user._id;
	const { label, weight_g, previousNutrition } = req.body;

	const safeWeightG = Number(weight_g);
	if (!label || !Number.isFinite(safeWeightG) || safeWeightG < 0) {
		throw new AppError(
			"Valid label and non-negative weight_g are required.",
			HTTP_STATUS.BAD_REQUEST,
		);
	}

	const newNutrition = await recalculateItemWithAiVision({
		label,
		weight_g: safeWeightG,
	});

	if (previousNutrition && typeof previousNutrition === "object") {
		const today = getCairoDateString();
		const existing = await Progress.findOne({
			user: userId,
			date: today,
		}).exec();

		if (existing) {
			const diffKcal =
				toSafeDecimal(newNutrition?.kcal, 0) -
				toSafeDecimal(previousNutrition?.kcal, 0);
			const diffProtein =
				toSafeDecimal(newNutrition?.protein_g, 0) -
				toSafeDecimal(previousNutrition?.protein_g, 0);
			const diffCarbs =
				toSafeDecimal(newNutrition?.carbs_g, 0) -
				toSafeDecimal(previousNutrition?.carbs_g, 0);
			const diffFats =
				toSafeDecimal(newNutrition?.fat_g, 0) -
				toSafeDecimal(previousNutrition?.fat_g, 0);

			existing.dailyStats.calories = Math.max(
				0,
				toSafeDecimal((existing.dailyStats.calories || 0) + diffKcal, 0),
			);
			existing.dailyStats.protein = Math.max(
				0,
				toSafeDecimal((existing.dailyStats.protein || 0) + diffProtein, 0),
			);
			existing.dailyStats.carbs = Math.max(
				0,
				toSafeDecimal((existing.dailyStats.carbs || 0) + diffCarbs, 0),
			);
			existing.dailyStats.fats = Math.max(
				0,
				toSafeDecimal((existing.dailyStats.fats || 0) + diffFats, 0),
			);

			existing.$locals = { ...(existing.$locals || {}), skipUserSync: true };
			await existing.save();
		}
	}

	res
		.status(HTTP_STATUS.OK)
		.send(
			ApiResponse("Item nutrition recalculated successfully.", newNutrition),
		);
});

export const getAiFoods = AsyncHandler(async (req, res) => {
	const query = String(req.query?.q ?? "").trim();
	const foods = await searchAiVisionFoods(query);
	const safeFoods = Array.isArray(foods) ? foods : [];

	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("AI foods retrieved successfully.", safeFoods));
});

export const getAiPlates = AsyncHandler(async (_, res) => {
	const plates = await getAiVisionPlates();
	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("Plates catalog retrieved successfully.", plates));
});

export const aiChatQuery = AsyncHandler(async (req, res) => {
	const { message } = req.body;
	if (!message || String(message).trim() === "") {
		throw new AppError(
			"Message is required for AI chat.",
			HTTP_STATUS.BAD_REQUEST,
		);
	}

	const userId = req.user._id;
	const userContextPayload = await buildUserAiContext(userId);

	try {
		const reply = await generateAiChatReply({
			message,
			userContextPayload,
		});

		res.status(HTTP_STATUS.OK).send(
			ApiResponse("AI response generated successfully.", {
				reply,
			}),
		);
	} catch (err) {
		throw new AppError(
			`AI Chat Service Error: ${err.message}`,
			HTTP_STATUS.SERVICE_UNAVAILABLE || 503,
		);
	}
});

export const regenerateAiPlan = AsyncHandler(async (req, res) => {
	const userId = req.user._id;

	const userContextPayload = await buildUserAiContext(userId);
	const newNutritionPlan = await generateAiNutritionPlan(userContextPayload);

	res
		.status(HTTP_STATUS.OK)
		.send(
			ApiResponse(
				"AI nutrition plan regenerated successfully.",
				newNutritionPlan,
			),
		);
});
