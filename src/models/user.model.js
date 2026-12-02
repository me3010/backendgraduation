import bcrypt from "bcrypt";
import mongoose from "mongoose";
import validator from "validator";
import { MODEL_OPTIONS } from "../config/constants.js";
import {
	calculateWaterDailyGoal,
	getCairoDateString,
	Water,
} from "./water.model.js";

const userSchema = new mongoose.Schema(
	{
		name: {
			type: String,
			required: [true, "Name is required"],
			trim: true,
			lowercase: true,
			maxlength: [50, "Name cannot exceed 50 characters"],
		},
		email: {
			type: String,
			required: [true, "Email is required"],
			trim: true,
			lowercase: true,
			unique: true,
			validate: {
				validator: (v) => validator.isEmail(v),
				message: "Invalid email format",
			},
		},
		password: {
			type: String,
			required: function () {
				return !this.googleId;
			},
			select: false,
			validate: {
				validator: function (value) {
					if (!value && this.googleId) return true;
					return /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@#$!%*?&])[A-Za-z\d@#$!%*?&]{8,26}$/.test(
						value,
					);
				},
				message:
					"Password must be 8-26 characters and contain uppercase, lowercase, number, and special character.",
			},
		},
		googleId: {
			type: String,
			trim: true,
			unique: true,
			sparse: true,
		},
		avatar: {
			type: String,
			default:
				"https://i.pinimg.com/736x/3f/94/70/3f9470b34a8e3f526dbdb022f9f19cf7.jpg",
			trim: true,
		},
		role: {
			type: String,
			trim: true,
			enum: ["admin", "user"],
			default: "user",
		},
		isVerified: {
			type: Boolean,
			default: false,
		},
		isActive: {
			type: Boolean,
			default: true,
		},
		age: {
			type: Number,
			required: [true, "Age is required"],
			min: [10, "Age must be at least 10 years"],
			max: [120, "Invalid age"],
		},
		gender: {
			type: String,
			required: [true, "Gender is required"],
			trim: true,
			enum: {
				values: ["male", "female"],
				message: "{VALUE} is not a valid gender",
			},
		},
		weight: {
			type: Number,
			required: [true, "Weight is required"],
			min: [30, "Weight must be at least 30 kg"],
			max: [300, "Invalid weight"],
		},
		height: {
			type: Number,
			required: [true, "Height is required"],
			min: [100, "Height must be at least 100 cm"],
			max: [250, "Invalid height"],
		},
		activityLevel: {
			type: String,
			trim: true,
			required: [true, "ActivityLevel is required"],
			enum: ["sedentary", "lightly_active", "moderately_active", "very_active"],
		},
		goal: {
			type: String,
			trim: true,
			required: [true, "Goal is required"],
			enum: ["lose_weight", "maintain_weight", "gain_muscle", "gain_weight"],
		},
		passwordChangedAt: Date,

		heardAboutUs: {
			type: String,
			trim: true,
			required: [true, "HeardAboutUs is required"],
			enum: {
				values: [
					"social_media",
					"friends",
					"search_engine",
					"advertisement",
					"other",
				],
				message: "{VALUE} is not a valid source",
			},
		},
		hasUsedBefore: {
			type: Boolean,
			required: true,
		},
		desiredWeight: {
			type: Number,
			required: [true, "DesiredWeight is required"],
			min: [45, "Desired weight must be at least 45 kg"],
			max: [150, "Invalid desired weight"],
		},
		weeklyGoalPace: {
			type: Number,
			required: [true, "Weekly goal pace is required"],
			min: [0.1, "Weekly pace must be at least 0.1 kg/week"],
			max: [1.5, "Weekly pace cannot exceed 1.5 kg/week for health safety"],
			default: 0.5,
		},
		paceCategory: {
			type: String,
			enum: ["slow", "recommended", "fast"],
			required: [true, "Pace category is required"],
			default: "recommended",
		},
		dailyCalorieGoal: {
			type: Number,
			required: [false, "Daily calorie goal is handled automatically"],
			min: [1000, "Daily calorie goal is too low for safe nutrition"],
			max: [5000, "Invalid daily calorie goal"],
		},
		mainObstacles: {
			type: [String],
			required: [true, "Please select at least one obstacle"],
			validate: {
				validator: (v) => Array.isArray(v) && v.length > 0,
				message: "At least one obstacle must be selected",
			},
			enum: {
				values: [
					"lack_of_consistency",
					"unhealthy_eating_habits",
					"lack_of_support",
					"busy_schedule",
					"lack_of_meal_inspiration",
				],
				message: "{VALUE} is not a valid obstacle",
			},
		},
		estimatedMonthsToGoal: {
			type: Number,
			required: [true, "Estimated months to goal is required"],
			min: [1, "Estimated time must be at least 1 month"],
		},
		dietPreference: {
			type: String,
			enum: {
				values: ["classic", "pescatarian", "vegetarian", "vegan"],
				message: "{VALUE} is not a valid diet preference",
			},
			default: "classic",
			required: [true, "Diet preference is required"],
		},
		personalAmbition: {
			type: String,
			required: [true, "Please select a personal ambition"],
			enum: {
				values: [
					"eat_and_live_healthier",
					"boost_energy_and_mood",
					"stay_motivated_and_consistent",
					"feel_better_about_my_body",
				],
				message: "{VALUE} is not a valid ambition",
			},
		},
		addBurnedCaloriesToTarget: {
			type: Boolean,
			required: [true, "Please specify if burned calories should be added"],
			default: false,
		},
		carryOverCalories: {
			type: Boolean,
			required: [
				true,
				"Please specify if extra calories should be carried over",
			],
			default: false,
		},
		healthConditions: {
			type: [String],
			default: ["none"],
			enum: {
				values: [
					"none",
					"diabetes_type_1",
					"diabetes_type_2",
					"hypertension",
					"hypothyroidism",
					"genetic_disorders",
					"other",
				],
				message: "{VALUE} is not a valid health condition",
			},
		},
		healthConditionDetails: {
			type: String,
			trim: true,
			default: "",
		},
		favorites: [
			{
				type: mongoose.Schema.Types.ObjectId,
				ref: "Recipe",
			},
		],
		notificationsSettings: {
			enabled: { type: Boolean, default: true },
			mealReminders: { type: Boolean, default: true },
			breakfast: {
				time: { type: String, default: "08:00 AM" },
				enabled: { type: Boolean, default: true },
			},
			lunch: {
				time: { type: String, default: "12:30 PM" },
				enabled: { type: Boolean, default: true },
			},
			dinner: {
				time: { type: String, default: "06:30 PM" },
				enabled: { type: Boolean, default: true },
			},
			snack: {
				time: { type: String, default: "04:00 PM" },
				enabled: { type: Boolean, default: false },
			},
			dessert: {
				time: { type: String, default: "08:00 PM" },
				enabled: { type: Boolean, default: false },
			},
			other: {
				time: { type: String, default: "10:00 PM" },
				enabled: { type: Boolean, default: false },
			},
			logWeight: {
				time: { type: String, default: "09:00 PM" },
				enabled: { type: Boolean, default: false },
			},
		},
	},
	MODEL_OPTIONS,
);

userSchema.set("toJSON", {
	transform: (_, ret) => {
		delete ret.password;
		delete ret.__v;
		return ret;
	},
});

userSchema.pre("save", async function () {
	this.$locals.weightModified = !this.isNew && this.isModified("weight");

	if (this.isModified("password") && this.password) {
		const salt = await bcrypt.genSalt(10);
		this.password = await bcrypt.hash(this.password, salt);
		if (!this.isNew) {
			this.passwordChangedAt = new Date(Date.now() - 1000);
		}
	}

	if (
		this.isNew ||
		this.isModified("weight") ||
		this.isModified("height") ||
		this.isModified("age") ||
		this.isModified("activityLevel") ||
		this.isModified("goal") ||
		this.isModified("weeklyGoalPace") ||
		this.isModified("healthConditions")
	) {
		const {
			weight,
			height,
			age,
			gender,
			activityLevel,
			goal,
			weeklyGoalPace = 0.5,
			healthConditions = [],
		} = this;

		if (weight && height && age && gender) {
			let bmr = 10 * weight + 6.25 * height - 5 * age;
			bmr = gender === "male" ? bmr + 5 : bmr - 161;

			const activityMultipliers = {
				sedentary: 1.2,
				lightly_active: 1.375,
				moderately_active: 1.55,
				very_active: 1.725,
			};
			const tdee = bmr * (activityMultipliers[activityLevel] || 1.2);

			let calorieTarget = tdee;
			const dailyPaceAdjustment = weeklyGoalPace * 1100;

			if (goal === "lose_weight") {
				calorieTarget -= dailyPaceAdjustment;
			} else if (goal === "gain_muscle" || goal === "gain_weight") {
				calorieTarget += 300;
			}

			if (
				Array.isArray(healthConditions) &&
				!healthConditions.includes("none")
			) {
				if (healthConditions.includes("hypothyroidism")) {
					calorieTarget -= 150;
				}
				if (
					healthConditions.includes("diabetes_type_1") ||
					healthConditions.includes("diabetes_type_2")
				) {
					calorieTarget -= 100;
				}
				if (
					healthConditions.includes("hypertension") &&
					goal === "lose_weight"
				) {
					calorieTarget -= 100;
				}
			}

			const minCalories = gender === "female" ? 1200 : 1500;
			this.dailyCalorieGoal = Math.max(Math.round(calorieTarget), minCalories);
		}
	}
});

userSchema.post("save", async (doc) => {
	if (doc.$locals?.weightModified && doc.weight) {
		const todayCairo = getCairoDateString();
		const newGoal = calculateWaterDailyGoal(doc.weight);
		const WaterModel = mongoose.models.Water || Water;

		await WaterModel.findOneAndUpdate(
			{ user: doc._id, date: todayCairo },
			{ $set: { dailyGoal: newGoal } },
		).catch(() => {});

		if (!doc.$locals?.skipProgressSync && mongoose.models.Progress) {
			await mongoose.models.Progress.findOneAndUpdate(
				{ user: doc._id, date: todayCairo },
				{
					$set: { weight: doc.weight },
					$setOnInsert: { user: doc._id, date: todayCairo },
				},
				{
					upsert: true,
					setDefaultsOnInsert: true,
					skipUserSync: true,
				},
			).catch(() => {});
		}
	}
});

userSchema.index({
	"notificationsSettings.enabled": 1,
	"notificationsSettings.mealReminders": 1,
});

userSchema.methods.comparePassword = async function (candidatePassword) {
	return await bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.changedPasswordAfter = function (JWTTimestamp) {
	if (this.passwordChangedAt) {
		const changedTimestamp = parseInt(
			this.passwordChangedAt.getTime() / 1000,
			10,
		);
		return JWTTimestamp < changedTimestamp;
	}
	return false;
};

export const User = mongoose.models.User || mongoose.model("User", userSchema);
