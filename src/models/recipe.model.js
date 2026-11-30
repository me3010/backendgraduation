import mongoose from "mongoose";
import { MODEL_OPTIONS } from "../config/constants.js";

const recipeIngredientSchema = new mongoose.Schema(
	{
		food: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "Food",
			required: [true, "Food reference is required for each ingredient"],
		},
		amount: {
			type: Number,
			required: [true, "Ingredient amount is required"],
			min: [0.1, "Amount must be greater than 0"],
		},
		unit: {
			type: String,
			enum: ["g", "ml", "piece", "cup", "tbsp", "tsp", "slice"],
			required: [true, "Ingredient unit is required"],
			lowercase: true,
			trim: true,
		},
	},
	{ _id: false },
);

const recipeSchema = new mongoose.Schema(
	{
		name: {
			type: String,
			required: [true, "Recipe name is required"],
			trim: true,
			lowercase: true,
			maxlength: [140, "Recipe name cannot exceed 140 characters"],
			index: true,
		},
		description: {
			type: String,
			trim: true,
			default: "",
		},
		ingredients: {
			type: [recipeIngredientSchema],
			default: [],
		},
		totalCalories: { type: Number, default: 0, min: 0 },
		totalProtein: { type: Number, default: 0, min: 0 },
		totalCarbs: { type: Number, default: 0, min: 0 },
		totalFats: { type: Number, default: 0, min: 0 },
		totalSugar: { type: Number, default: 0, min: 0 },
		totalFiber: { type: Number, default: 0, min: 0 },
		totalSodium: { type: Number, default: 0, min: 0 },
		totalPotassium: { type: Number, default: 0, min: 0 },
		totalCholesterol: { type: Number, default: 0, min: 0 },
		servings: {
			type: Number,
			required: [true, "Number of servings is required"],
			default: 1,
			min: [1, "Servings must be at least 1"],
		},
		prepTime: { type: Number, default: 0, min: 0 },
		cookTime: { type: Number, default: 0, min: 0 },
		instructions: [
			{
				type: String,
				trim: true,
			},
		],
		image: {
			type: String,
			trim: true,
			default: "",
		},
		category: {
			type: String,
			enum: ["breakfast", "lunch", "dinner", "snack", "dessert", "other"],
			default: "other",
			index: true,
		},
		isCustom: {
			type: Boolean,
			default: false,
			index: true,
		},
		createdBy: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "User",
			default: null,
		},
	},
	{
		...MODEL_OPTIONS,
		toJSON: {
			virtuals: true,
			transform: (_, ret) => {
				delete ret.__v;
				return ret;
			},
		},
		toObject: { virtuals: true },
	},
);

recipeSchema.index({ name: "text", category: "text" });
recipeSchema.index({ isCustom: 1, createdBy: 1 });

recipeSchema.pre("save", function () {
	if (!this.isCustom) {
		this.createdBy = null;
	}
});

recipeSchema.pre("findOneAndUpdate", function () {
	const update = this.getUpdate();
	if (!update) return;
	const target = update.$set || update;

	if (target.isCustom === false) {
		target.createdBy = null;
	}
});

recipeSchema.virtual("perServing").get(function () {
	const count = this.servings && this.servings > 0 ? this.servings : 1;
	return {
		calories: Math.round((this.totalCalories / count) * 10) / 10,
		protein: Math.round((this.totalProtein / count) * 10) / 10,
		carbs: Math.round((this.totalCarbs / count) * 10) / 10,
		fats: Math.round((this.totalFats / count) * 10) / 10,
	};
});

export const Recipe =
	mongoose.models.Recipe || mongoose.model("Recipe", recipeSchema);
