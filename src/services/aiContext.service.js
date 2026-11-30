import { User } from "../models/user.model.js";
import { Food } from "../models/food.model.js";
import { Recipe } from "../models/recipe.model.js";
import { Water, getCairoDateString } from "../models/water.model.js";
import { Progress } from "../models/progress.model.js";

const toSafeNumber = (val, fallback = 0) => {
	const num = Number(val);
	return Number.isFinite(num) ? num : fallback;
};

export const buildUserAiContext = async (userId) => {
	const user = await User.findById(userId).lean();
	if (!user) throw new Error("User not found");

	const {
		weight,
		height,
		age,
		gender,
		activityLevel,
		goal,
		weeklyGoalPace = 0.5,
		paceCategory = "recommended",
		estimatedMonthsToGoal,
		desiredWeight,
		hasUsedBefore,
		mainObstacles = [],
		dietPreference = "classic",
		personalAmbition,
		addBurnedCaloriesToTarget = false,
		carryOverCalories = false,
		healthConditions = ["none"],
		healthConditionDetails = "",
	} = user;

	const safeWeight =
		toSafeNumber(weight, 70) > 0 ? toSafeNumber(weight, 70) : 70;
	const dailyCalories =
		toSafeNumber(user.dailyCalorieGoal, 2000) > 0
			? Math.round(toSafeNumber(user.dailyCalorieGoal, 2000))
			: 2000;

	const proteinGrams = Math.round(
		safeWeight * (goal === "gain_muscle" ? 2.2 : 1.8),
	);
	const fatGrams = Math.round((dailyCalories * 0.25) / 9);
	const carbGrams = Math.max(
		Math.round((dailyCalories - (proteinGrams * 4 + fatGrams * 9)) / 4),
		50,
	);

	let waterGoalMl = safeWeight * 35;
	if (["very_active", "moderately_active"].includes(activityLevel)) {
		waterGoalMl += 500;
	}

	const todayStr = getCairoDateString();

	const [waterLog, todayProgress, availableFoods, availableRecipes] =
		await Promise.all([
			Water.findOne({ user: userId, date: todayStr }).lean(),
			Progress.findOne({ user: userId, date: todayStr }).lean(),
			Food.find({ $or: [{ isCustom: false }, { createdBy: userId }] })
				.select(
					"name calories protein carbs fats sugar sodium category servingSize servingUnit",
				)
				.limit(25)
				.lean(),
			Recipe.find({ $or: [{ isCustom: false }, { createdBy: userId }] })
				.select(
					"name totalCalories totalProtein totalCarbs totalFats totalSugar totalSodium totalFiber category instructions prepTime cookTime",
				)
				.limit(20)
				.lean(),
		]);

	const finalWaterGoalMl = Math.round(
		toSafeNumber(waterLog?.dailyGoal, 0) > 0
			? toSafeNumber(waterLog.dailyGoal, waterGoalMl)
			: waterGoalMl,
	);
	const waterConsumedMl = Math.max(0, toSafeNumber(waterLog?.amount, 0));
	const consumedCalories = Math.max(
		0,
		toSafeNumber(todayProgress?.dailyStats?.calories, 0),
	);
	const consumedProtein = Math.max(
		0,
		toSafeNumber(todayProgress?.dailyStats?.protein, 0),
	);
	const consumedCarbs = Math.max(
		0,
		toSafeNumber(todayProgress?.dailyStats?.carbs, 0),
	);
	const consumedFats = Math.max(
		0,
		toSafeNumber(todayProgress?.dailyStats?.fats, 0),
	);

	return {
		userProfile: {
			name: user.name,
			age,
			gender,
			currentWeightKg: safeWeight,
			desiredWeightKg: desiredWeight,
			heightCm: height,
			goal,
			weeklyGoalPaceKg: toSafeNumber(weeklyGoalPace, 0.5),
			paceCategory,
			estimatedMonthsToGoal,
			hasUsedDietAppsBefore: hasUsedBefore,
			mainObstacles,
			dietPreference,
			personalAmbition,
			healthConditions,
			healthConditionDetails:
				healthConditionDetails || "No custom details provided",
			calorieSettings: {
				addBurnedCaloriesToTarget: Boolean(addBurnedCaloriesToTarget),
				carryOverCalories: Boolean(carryOverCalories),
			},
		},
		dailyTargets: {
			calories: dailyCalories,
			proteinGrams,
			carbGrams,
			fatGrams,
			waterGoalMl: finalWaterGoalMl,
		},
		todayIntakeStatus: {
			consumedCalories,
			remainingCalories: Math.max(dailyCalories - consumedCalories, 0),
			consumedProtein,
			remainingProtein: Math.max(proteinGrams - consumedProtein, 0),
			consumedCarbs,
			remainingCarbs: Math.max(carbGrams - consumedCarbs, 0),
			consumedFats,
			remainingFats: Math.max(fatGrams - consumedFats, 0),
		},
		todayWaterStatus: {
			consumedMl: waterConsumedMl,
			remainingMl: Math.max(finalWaterGoalMl - waterConsumedMl, 0),
			percentage: Math.min(
				Math.round((waterConsumedMl / (finalWaterGoalMl || 1)) * 100),
				100,
			),
		},
		systemDatabase: {
			foods: availableFoods,
			recipes: availableRecipes,
		},
	};
};
