import https from "node:https";
import environment from "../config/environment.js";

const getGroqConfig = () => {
	const apiKey = (
		environment.groq?.apiKey ||
		process.env.GROQ_API_KEY ||
		""
	).trim();

	if (!apiKey) {
		throw new Error(
			"FATAL SECURITY ERROR: GROQ_API_KEY is missing in environment variables.",
		);
	}

	return {
		apiKey,
		model:
			environment.groq?.model ||
			process.env.GROQ_MODEL ||
			"openai/gpt-oss-120b",
	};
};

const cleanJsonResponse = (rawText) => {
	let cleaned = String(rawText || "").trim();
	if (cleaned.startsWith("```json")) {
		cleaned = cleaned.replace(/^```json\s*/, "").replace(/\s*```$/, "");
	} else if (cleaned.startsWith("```")) {
		cleaned = cleaned.replace(/^```\s*/, "").replace(/\s*```$/, "");
	}
	return cleaned;
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isTransientGroqError = (error) => {
	const msg = String(error?.message || "");
	return (
		msg.includes("503") ||
		msg.includes("UNAVAILABLE") ||
		msg.includes("429") ||
		msg.includes("timed out") ||
		msg.includes("socket hang up") ||
		msg.includes("ECONNRESET") ||
		msg.includes("ETIMEDOUT")
	);
};

const toSafeNumber = (val, fallback) => {
	const num = Number(val);
	return Number.isFinite(num) && num >= 0 ? Math.round(num) : fallback;
};

const DEFAULT_MEAL_TEMPLATES = [
	{
		mealType: "Breakfast",
		title: "Oats with Greek Yogurt & Berries",
		ratio: 0.28,
		macroSplit: { protein: 0.25, carbs: 0.5, fats: 0.25 },
	},
	{
		mealType: "Lunch",
		title: "Grilled Chicken Breast, Brown Rice & Greens",
		ratio: 0.37,
		macroSplit: { protein: 0.35, carbs: 0.42, fats: 0.23 },
	},
	{
		mealType: "Dinner",
		title: "Baked Fish, Quinoa & Steamed Vegetables",
		ratio: 0.25,
		macroSplit: { protein: 0.38, carbs: 0.34, fats: 0.28 },
	},
	{
		mealType: "Snack",
		title: "Apple Slices with Almonds",
		ratio: 0.1,
		macroSplit: { protein: 0.18, carbs: 0.47, fats: 0.35 },
	},
];

const buildDefaultMealItem = (template, baseCalories, conditions) => {
	const calories = Math.max(100, Math.round(baseCalories * template.ratio));
	const protein = Math.round((calories * template.macroSplit.protein) / 4);
	const carbs = Math.round((calories * template.macroSplit.carbs) / 4);
	const fats = Math.round((calories * template.macroSplit.fats) / 9);

	return {
		mealType: template.mealType,
		title: template.title,
		calories,
		protein,
		carbs,
		fats,
		whySafeForCondition:
			conditions.length > 0
				? `Balanced portion aligned with ${conditions.join(", ")} precautions; review specific ingredients with your physician.`
				: "Balanced whole-food portion aligned with your daily energy and macro targets.",
	};
};

const ensureCompleteMealPlan = (meals, baseCalories, conditions) => {
	const existingTypes = new Set(
		meals.map((m) =>
			String(m.mealType || "")
				.trim()
				.toLowerCase(),
		),
	);

	const completed = [...meals];
	for (const template of DEFAULT_MEAL_TEMPLATES) {
		if (!existingTypes.has(template.mealType.toLowerCase())) {
			completed.push(buildDefaultMealItem(template, baseCalories, conditions));
		}
	}

	return completed;
};

const callGroqChatCompletion = ({
	messages,
	temperature = 0.2,
	jsonMode = false,
	timeoutMs = 15000,
}) => {
	const { apiKey, model } = getGroqConfig();

	return new Promise((resolve, reject) => {
		const bodyObj = {
			model,
			temperature,
			messages,
			...(jsonMode ? { response_format: { type: "json_object" } } : {}),
		};

		const payload = JSON.stringify(bodyObj);

		const req = https.request(
			{
				hostname: "api.groq.com",
				port: 443,
				family: 4,
				path: "/openai/v1/chat/completions",
				method: "POST",
				headers: {
					Authorization: `Bearer ${apiKey}`,
					"Content-Type": "application/json",
					"Content-Length": Buffer.byteLength(payload),
				},
				timeout: timeoutMs,
			},
			(res) => {
				let rawData = "";
				res.on("data", (chunk) => {
					rawData += chunk;
				});
				res.on("end", () => {
					if (res.statusCode < 200 || res.statusCode >= 300) {
						return reject(new Error(`Groq HTTP ${res.statusCode}: ${rawData}`));
					}
					try {
						const parsed = JSON.parse(rawData);
						const text = parsed?.choices?.[0]?.message?.content || "";
						resolve(String(text).trim());
					} catch (parseErr) {
						reject(parseErr);
					}
				});
			},
		);

		req.on("timeout", () => {
			req.destroy();
			reject(new Error("Groq request timed out."));
		});

		req.on("error", (err) => {
			reject(err);
		});

		req.write(payload);
		req.end();
	});
};

const callGroqWithRetry = async (options, retries = 2) => {
	let lastError;
	for (let attempt = 0; attempt <= retries; attempt++) {
		try {
			return await callGroqChatCompletion(options);
		} catch (error) {
			lastError = error;
			const msg = String(error?.message || "");
			if (msg.includes("401") || msg.includes("invalid_api_key")) {
				throw error;
			}
			if (!isTransientGroqError(error) || attempt === retries) {
				throw error;
			}
			await sleep(600 * (attempt + 1));
		}
	}
	throw lastError;
};

const buildDeterministicFallbackPlan = (
	userContextPayload,
	conditions,
	hasGeneticDisorder,
) => {
	const { userProfile, dailyTargets, todayWaterStatus, todayIntakeStatus } =
		userContextPayload;

	const targetCalories = toSafeNumber(dailyTargets.calories, 2000);
	const remainingCalories =
		Number(todayIntakeStatus?.remainingCalories) > 0
			? Math.round(Number(todayIntakeStatus.remainingCalories))
			: targetCalories;

	const waterGoalMl = toSafeNumber(dailyTargets.waterGoalMl, 2500);
	const remainingWaterMl =
		todayWaterStatus?.remainingMl !== undefined
			? Math.max(0, Math.round(Number(todayWaterStatus.remainingMl)))
			: waterGoalMl;

	const mealPlan = DEFAULT_MEAL_TEMPLATES.map((m) =>
		buildDefaultMealItem(m, remainingCalories, conditions),
	);

	const conditionNote =
		conditions.length > 0
			? `Recorded conditions: ${conditions.join(", ")}${
					userProfile.healthConditionDetails
						? ` (${userProfile.healthConditionDetails})`
						: ""
				}. `
			: "No active medical conditions recorded. ";

	return {
		medicalEvaluation: `${conditionNote}This plan is general nutritional guidance (not a formal medical diagnosis) and should be reviewed with a qualified physician${
			hasGeneticDisorder ? " or clinical geneticist" : ""
		}. Generated via fallback mode due to temporary AI service unavailability.`,
		recordedConditionsSummary: {
			hasConditions: conditions.length > 0,
			hasGeneticDisorders: hasGeneticDisorder,
			conditions,
		},
		recommendedCalorieTarget: targetCalories,
		macroBreakdown: {
			proteinGrams: toSafeNumber(dailyTargets.proteinGrams, 120),
			carbGrams: toSafeNumber(dailyTargets.carbGrams, 200),
			fatGrams: toSafeNumber(dailyTargets.fatGrams, 60),
		},
		mealPlan,
		hydrationAdvice: `Aim for ${waterGoalMl} ml total water today (${remainingWaterMl} ml remaining), spread evenly across daytime intervals.`,
		lifestyleTips: [
			`Stay consistent with your ${
				userProfile.weeklyGoalPaceKg ?? 0.5
			} kg/week pace toward ${userProfile.desiredWeightKg ?? "your target"} kg.`,
			"Prioritize sleep consistency, whole foods, and gradual portion control.",
		],
	};
};

export const generateAiNutritionPlan = async (userContextPayload) => {
	let conditions = [];
	let hasGeneticDisorder = false;

	try {
		if (!userContextPayload?.userProfile || !userContextPayload?.dailyTargets) {
			throw new Error("Invalid or incomplete user context payload provided.");
		}

		const { userProfile, dailyTargets, todayWaterStatus, todayIntakeStatus } =
			userContextPayload;

		conditions = Array.isArray(userProfile.healthConditions)
			? userProfile.healthConditions.filter((c) => c && c !== "none")
			: [];
		hasGeneticDisorder = conditions.includes("genetic_disorders");

		const prompt = `
Analyze the user JSON context concisely and enforce strict clinical safety.
Context: ${JSON.stringify(userContextPayload)}
Conditions: ${conditions.length > 0 ? conditions.join(", ") : "none"}
Genetic disorders: ${hasGeneticDisorder ? "YES" : "NO"}
Health details: "${userProfile.healthConditionDetails || "none"}"

Rules:
1. Medical evaluation: state recorded conditions, custom health notes, precautions/exclusions, and note that this is nutritional guidance (not a formal medical diagnosis) requiring physician/geneticist consultation.
2. Personalization: cover obstacles (${
			userProfile.mainObstacles?.join(", ") || "none"
		}), ambition ("${userProfile.personalAmbition || "healthier lifestyle"}"), and pace (${
			userProfile.weeklyGoalPaceKg
		} kg/week, ${userProfile.paceCategory}) toward ${
			userProfile.desiredWeightKg
		} kg in ${userProfile.estimatedMonthsToGoal} months.
3. Meal plan: 3 main meals (Breakfast, Lunch, Dinner) + 1 Snack matching ${
			dailyTargets.calories
		} kcal (remaining today: ${
			todayIntakeStatus?.remainingCalories ?? dailyTargets.calories
		} kcal) and diet (${userProfile.dietPreference}).
   CRITICAL MACRO VARIATION RULE: Each mealType (Breakfast, Lunch, Dinner, Snack) MUST have distinct, tailored calories and macro ratios (protein, carbs, fats) appropriate for its meal role and portion size—DO NOT copy or repeat identical calories/macros across different meals. For example: Breakfast (~25-30% kcal, moderate-high carbs + protein), Lunch (~35-40% kcal, higher protein + complex carbs), Dinner (~25-30% kcal, lean protein + moderate carbs + controlled fats), Snack (~8-12% kcal, lighter calories and tailored macros).
   DESCRIPTION ACCURACY RULE: Ensure "whySafeForCondition" accurately matches that specific meal's actual protein, carbs, and fats numbers (for example, do not call a meal "high protein" if its protein grams are low compared to carbs/fats).
4. Hydration: advice for ${
			dailyTargets.waterGoalMl
		} ml goal and ${todayWaterStatus?.remainingMl ?? dailyTargets.waterGoalMl} ml remaining.
5. Output ONLY valid raw JSON matching this schema:
{
  "medicalEvaluation": "string",
  "recordedConditionsSummary": {
    "hasConditions": ${conditions.length > 0},
    "hasGeneticDisorders": ${hasGeneticDisorder},
    "conditions": ${JSON.stringify(conditions)}
  },
  "recommendedCalorieTarget": ${dailyTargets.calories},
  "macroBreakdown": {
    "proteinGrams": ${dailyTargets.proteinGrams},
    "carbGrams": ${dailyTargets.carbGrams},
    "fatGrams": ${dailyTargets.fatGrams}
  },
  "mealPlan": [
    {
      "mealType": "Breakfast | Lunch | Dinner | Snack",
      "title": "string",
      "calories": 400,
      "protein": 30,
      "carbs": 40,
      "fats": 10,
      "whySafeForCondition": "string"
    }
  ],
  "hydrationAdvice": "string",
  "lifestyleTips": ["string", "string"]
}
`;

		const rawResponse = await callGroqWithRetry(
			{
				messages: [
					{
						role: "system",
						content:
							"You are HealthAI, an expert clinical nutritionist and medical safety advisor. Output strictly valid JSON matching the requested schema.",
					},
					{
						role: "user",
						content: prompt,
					},
				],
				temperature: 0.2,
				jsonMode: true,
				timeoutMs: 15000,
			},
			2,
		);

		if (!rawResponse) {
			throw new Error("Received empty response from Groq model.");
		}

		const rawText = cleanJsonResponse(rawResponse);
		const parsedPlan = JSON.parse(rawText);

		const safeCaloriesTarget = toSafeNumber(dailyTargets.calories, 2000);
		const safeProteinTarget = toSafeNumber(dailyTargets.proteinGrams, 120);
		const safeCarbTarget = toSafeNumber(dailyTargets.carbGrams, 200);
		const safeFatTarget = toSafeNumber(dailyTargets.fatGrams, 60);
		const safeWaterTarget = toSafeNumber(dailyTargets.waterGoalMl, 2500);
		const remainingCaloriesForMeals =
			Number(todayIntakeStatus?.remainingCalories) > 0
				? Math.round(Number(todayIntakeStatus.remainingCalories))
				: safeCaloriesTarget;

		const sanitizedMeals = Array.isArray(parsedPlan?.mealPlan)
			? parsedPlan.mealPlan.map((meal) => ({
					mealType: String(meal?.mealType || "Meal"),
					title: String(meal?.title || "Balanced Meal"),
					calories: toSafeNumber(meal?.calories, 0),
					protein: toSafeNumber(meal?.protein, 0),
					carbs: toSafeNumber(meal?.carbs, 0),
					fats: toSafeNumber(meal?.fats, 0),
					whySafeForCondition: String(
						meal?.whySafeForCondition ||
							"Aligned with your daily nutritional targets and health profile.",
					),
				}))
			: [];

		const completedMeals = ensureCompleteMealPlan(
			sanitizedMeals,
			remainingCaloriesForMeals,
			conditions,
		);

		const fallbackTips = [
			`Stay consistent with your ${
				userProfile.weeklyGoalPaceKg ?? 0.5
			} kg/week pace toward ${userProfile.desiredWeightKg ?? "your target"} kg.`,
			"Prioritize regular physical activity, quality sleep, and balanced portion sizes.",
		];

		const sanitizedTips =
			Array.isArray(parsedPlan?.lifestyleTips) &&
			parsedPlan.lifestyleTips.map(String).filter((t) => t.trim().length > 0)
				.length > 0
				? parsedPlan.lifestyleTips
						.map(String)
						.filter((t) => t.trim().length > 0)
				: fallbackTips;

		return {
			...parsedPlan,
			recommendedCalorieTarget: toSafeNumber(
				parsedPlan?.recommendedCalorieTarget,
				safeCaloriesTarget,
			),
			macroBreakdown: {
				proteinGrams: toSafeNumber(
					parsedPlan?.macroBreakdown?.proteinGrams,
					safeProteinTarget,
				),
				carbGrams: toSafeNumber(
					parsedPlan?.macroBreakdown?.carbGrams,
					safeCarbTarget,
				),
				fatGrams: toSafeNumber(
					parsedPlan?.macroBreakdown?.fatGrams,
					safeFatTarget,
				),
			},
			mealPlan: completedMeals,
			hydrationAdvice:
				String(parsedPlan?.hydrationAdvice || "").trim() ||
				`Aim for ${safeWaterTarget} ml of water today, spread evenly across daytime intervals.`,
			lifestyleTips: sanitizedTips,
		};
	} catch (error) {
		const msg = String(error?.message || "");
		if (msg.includes("401") || msg.includes("invalid_api_key")) {
			console.error("generateAiNutritionPlan auth error:", error);
			throw new Error(`AI Service Security/Execution Error: ${error.message}`);
		}

		if (
			userContextPayload?.userProfile &&
			userContextPayload?.dailyTargets &&
			isTransientGroqError(error)
		) {
			console.warn(
				"Groq temporarily unavailable/overloaded, returning deterministic fallback plan:",
				error.message,
			);
			return buildDeterministicFallbackPlan(
				userContextPayload,
				conditions,
				hasGeneticDisorder,
			);
		}

		console.error("generateAiNutritionPlan raw error:", error);
		throw new Error(`AI Service Security/Execution Error: ${error.message}`);
	}
};

export const generateAiChatReply = async ({ message, userContextPayload }) => {
	const conditions = Array.isArray(
		userContextPayload?.userProfile?.healthConditions,
	)
		? userContextPayload.userProfile.healthConditions.filter(
				(c) => c && c !== "none",
			)
		: [];
	const hasGeneticDisorder = conditions.includes("genetic_disorders");

	const systemPrompt = `You are NutriAI, an expert clinical nutritionist chatting with a user.
Here is their health profile context:
${JSON.stringify(userContextPayload, null, 2)}

Important clinical & accuracy rules:
- Always respond in the same language as the user's message (Arabic if the user writes in Arabic, English if the user writes in English).
- Active conditions in profile: ${
		conditions.length > 0 ? conditions.join(", ") : "none"
	}.
- Has genetic disorders flag: ${hasGeneticDisorder ? "YES" : "NO"}.
- Whenever discussing health, diet suitability, or medical precautions—or if the user asks about their health profile—explicitly mention any recorded condition (including genetic disorders if present) and any custom healthConditionDetails, while clarifying that this is nutritional guidance and not a medical diagnosis.
- When suggesting meals or foods for the rest of today, respect or explicitly compare against todayIntakeStatus.remainingCalories (and remainingProtein, remainingCarbs, remainingFats if provided), and verify macro sums carefully so calculations are accurate.
Provide professional, concise, encouraging, and medically safe responses.`;

	const reply = await callGroqWithRetry(
		{
			messages: [
				{ role: "system", content: systemPrompt },
				{ role: "user", content: String(message) },
			],
			temperature: 0.4,
			jsonMode: false,
			timeoutMs: 15000,
		},
		2,
	);

	if (!reply) {
		throw new Error("Received empty response from Groq chat model.");
	}

	return reply;
};
