import Joi from "joi";

import objectIdSchema from "./id.schema.js";
import otpFieldSchema from "./otp.schema.js";

export const emailPayloadSchema = Joi.object({
	to: Joi.string().email().required(),
	subject: Joi.string().required(),
	html: Joi.string().required(),
})
	.required()
	.unknown(false);
///////////////////////////////////////
export const generateTokenSchema = Joi.object({
	userId: objectIdSchema,
	userRole: Joi.string().trim().required(),
	ip: Joi.string().trim().allow(null, ""),
	userAgent: Joi.string().trim().allow(null, ""),
}).unknown(false);

////////////////////////////////////////////////////////////////////////

export const refreshTokenSchema = Joi.object({
	incomingRefreshToken: Joi.string().trim().required(),
	currentIp: Joi.string().trim().allow(null, ""),
	currentUserAgent: Joi.string().trim().allow(null, ""),
}).unknown(false);
////////////////////////////////////////////////
const time12hJoi = Joi.string()
	.trim()
	.pattern(/^(0[1-9]|1[0-2]):[0-5][0-9]\s?(AM|PM)$/i)
	.custom((value) => {
		const match = value
			.trim()
			.match(/^(0[1-9]|1[0-2]):([0-5][0-9])\s?(AM|PM)$/i);
		return `${match[1]}:${match[2]} ${match[3].toUpperCase()}`;
	}, "Normalize 12h time")
	.messages({
		"string.pattern.base":
			"Time must be in valid 12-hour format (e.g., 08:00 AM).",
	});

const mealNotificationJoi = Joi.object({
	time: time12hJoi.optional(),
	enabled: Joi.boolean().optional(),
});

export const notificationsSettingsJoi = Joi.object({
	enabled: Joi.boolean(),
	mealReminders: Joi.boolean(),
	breakfast: mealNotificationJoi,
	lunch: mealNotificationJoi,
	dinner: mealNotificationJoi,
	snack: mealNotificationJoi,
	dessert: mealNotificationJoi,
	other: mealNotificationJoi,
	logWeight: mealNotificationJoi,
});

export const createUserSchema = Joi.object({
	name: Joi.string().trim().max(50).required().messages({
		"string.empty": "Name is required",
		"string.max": "Name cannot exceed 50 characters",
		"any.required": "Name is required",
	}),

	email: Joi.string().email().trim().lowercase().required().messages({
		"string.email": "Invalid email format",
		"any.required": "Email is required",
	}),

	password: Joi.string()
		.pattern(
			/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@#$!%*?&])[A-Za-z\d@#$!%*?&]{8,26}$/,
		)
		.when("googleId", {
			is: Joi.exist(),
			// biome-ignore lint/suspicious/noThenProperty: Joi conditional schema syntax
			then: Joi.optional().allow("", null),
			otherwise: Joi.required(),
		})
		.messages({
			"string.pattern.base":
				"Password must be 8-26 characters and contain uppercase, lowercase, number, and special character.",
			"any.required": "Password is required",
		}),

	avatar: Joi.string().trim().optional(),

	role: Joi.string().valid("admin", "user").default("user"),

	age: Joi.number().integer().min(10).max(120).required().messages({
		"number.base": "Age must be a number",
		"number.min": "Age must be at least 10 years",
		"number.max": "Invalid age",
		"any.required": "Age is required",
	}),

	gender: Joi.string().valid("male", "female").required().messages({
		"any.only": "{#value} is not a valid gender",
		"any.required": "Gender is required",
	}),

	weight: Joi.number().min(30).max(300).required().messages({
		"number.min": "Weight must be at least 30 kg",
		"number.max": "Invalid weight",
		"any.required": "Weight is required",
	}),

	height: Joi.number().min(100).max(250).required().messages({
		"number.min": "Height must be at least 100 cm",
		"number.max": "Invalid height",
		"any.required": "Height is required",
	}),

	activityLevel: Joi.string()
		.valid("sedentary", "lightly_active", "moderately_active", "very_active")
		.required()
		.messages({
			"any.required": "ActivityLevel is required",
		}),

	goal: Joi.string()
		.valid("lose_weight", "maintain_weight", "gain_muscle", "gain_weight")
		.required()
		.messages({
			"any.required": "Goal is required",
		}),

	heardAboutUs: Joi.string()
		.valid("social_media", "friends", "search_engine", "advertisement", "other")
		.required()
		.messages({
			"any.required": "HeardAboutUs is required",
		}),

	hasUsedBefore: Joi.boolean().required().messages({
		"any.required": "HasUsedBefore is required",
	}),

	desiredWeight: Joi.number().min(45).max(150).required().messages({
		"number.min": "Desired weight must be at least 45 kg",
		"number.max": "Invalid desired weight",
		"any.required": "DesiredWeight is required",
	}),

	weeklyGoalPace: Joi.number().min(0.1).max(1.5).default(0.5).messages({
		"number.min": "Weekly pace must be at least 0.1 kg/week",
		"number.max": "Weekly pace cannot exceed 1.5 kg/week for health safety",
	}),

	paceCategory: Joi.string()
		.valid("slow", "recommended", "fast")
		.default("recommended"),

	dailyCalorieGoal: Joi.number().min(1000).max(5000).optional().messages({
		"number.min": "Daily calorie goal is too low for safe nutrition",
		"number.max": "Invalid daily calorie goal",
	}),

	mainObstacles: Joi.array()
		.items(
			Joi.string().valid(
				"lack_of_consistency",
				"unhealthy_eating_habits",
				"lack_of_support",
				"busy_schedule",
				"lack_of_meal_inspiration",
			),
		)
		.min(1)
		.required()
		.messages({
			"array.min": "At least one obstacle must be selected",
			"any.required": "Please select at least one obstacle",
		}),

	estimatedMonthsToGoal: Joi.number().min(1).required().messages({
		"number.min": "Estimated time must be at least 1 month",
		"any.required": "Estimated months to goal is required",
	}),

	dietPreference: Joi.string()
		.valid("classic", "pescatarian", "vegetarian", "vegan")
		.default("classic"),

	personalAmbition: Joi.string()
		.valid(
			"eat_and_live_healthier",
			"boost_energy_and_mood",
			"stay_motivated_and_consistent",
			"feel_better_about_my_body",
		)
		.required()
		.messages({
			"any.required": "Please select a personal ambition",
		}),

	addBurnedCaloriesToTarget: Joi.boolean().default(false),

	carryOverCalories: Joi.boolean().default(false),

	healthConditions: Joi.array()
		.items(
			Joi.string().valid(
				"none",
				"diabetes_type_1",
				"diabetes_type_2",
				"hypertension",
				"hypothyroidism",
				"genetic_disorders",
				"other",
			),
		)
		.default(["none"]),

	healthConditionDetails: Joi.string().allow("", null).trim().optional(),

	favorites: Joi.array().items(objectIdSchema).optional(),

	notificationsSettings: notificationsSettingsJoi.optional(),

	isVerified: Joi.boolean().default(false),
	isActive: Joi.boolean().default(true),
}).unknown(false);
/////////////////////////////////////
const allKeys = Object.keys(createUserSchema.describe().keys || {});

let schema = createUserSchema.keys({
	email: Joi.forbidden(),
	password: Joi.forbidden(),
});

allKeys.forEach((key) => {
	if (!["email", "password", "googleId"].includes(key)) {
		schema = schema.fork(key, (s) => s.optional());
	}
});

export const updateUserSchema = schema.min(1);
///////////////////////////////////////////////////////////////////////
export const verifyOtpSchema = Joi.object({
	email: createUserSchema.extract("email"),
	otp: otpFieldSchema,
}).unknown(false);

/////////////////////////////////////
export const deleteSessionParamsSchema = Joi.object({
	sessionId: Joi.string().guid({ version: "uuidv4" }).required(),
}).unknown(false);
//////////////////////////////////////////
export const forgotPasswordSchema = Joi.object({
	email: createUserSchema.extract("email"),
}).unknown(false);
/////////////////////////////////////////
export const verifyForgotPasswordOtpSchema = verifyOtpSchema
	.keys({
		newPassword: createUserSchema.extract("password"),
	})
	.unknown(false);
/////////////////////////////////////
export const loginSchema = Joi.object({
	email: createUserSchema.extract("email"),
	password: createUserSchema.extract("password"),
}).unknown(false);
////////////////////////////////////////////////////////////////////////
export const registerSchema = Joi.object({
	name: createUserSchema.extract("name"),
	email: createUserSchema.extract("email"),
	password: createUserSchema.extract("password"),
}).unknown(false);
///////////////////////////////////////////////////
export const createOtpSchema = verifyOtpSchema
	.keys({
		userData: registerSchema,
	})
	.unknown(false);
/////////////////////////
