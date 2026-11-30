import mongoose from "mongoose";
import { MODEL_OPTIONS } from "../config/constants.js";

const altMeasureSchema = new mongoose.Schema(
	{
		unit: {
			type: String,
			required: [true, "Alternative unit is required"],
			enum: ["g", "ml", "piece", "cup", "tbsp", "tsp", "slice"],
			lowercase: true,
			trim: true,
		},
		equivalentInServingUnit: {
			type: Number,
			required: [true, "Equivalent amount in serving unit is required"],
			min: [0.1, "Equivalent amount must be greater than 0"],
		},
	},
	{ _id: false },
);

const foodSchema = new mongoose.Schema(
	{
		name: {
			type: String,
			required: [true, "Food name is required"],
			trim: true,
			lowercase: true,
			maxlength: [120, "Food name cannot exceed 120 characters"],
		},
		calories: {
			type: Number,
			required: [true, "Calories are required"],
			min: [0, "Calories cannot be negative"],
		},
		protein: {
			type: Number,
			required: [true, "Protein is required"],
			min: [0, "Protein cannot be negative"],
		},
		carbs: {
			type: Number,
			required: [true, "Carbohydrates are required"],
			min: [0, "Carbs cannot be negative"],
		},
		fats: {
			type: Number,
			required: [true, "Fats are required"],
			min: [0, "Fats cannot be negative"],
		},
		fiber: { type: Number, default: 0, min: 0 },
		sugar: { type: Number, default: 0, min: 0 },
		sodium: { type: Number, default: 0, min: 0 },
		potassium: { type: Number, default: 0, min: 0 },
		cholesterol: { type: Number, default: 0, min: 0 },
		servingSize: {
			type: Number,
			required: [true, "Serving size is required"],
			min: [0.1, "Serving size must be greater than 0"],
			default: 100,
		},
		servingUnit: {
			type: String,
			enum: ["g", "ml", "piece", "cup", "tbsp", "tsp", "slice"],
			default: "g",
			required: true,
		},
		altMeasures: {
			type: [altMeasureSchema],
			default: [],
		},
		category: {
			type: String,
			enum: [
				"protein",
				"carbs",
				"fats",
				"fruits",
				"vegetables",
				"dairy",
				"beverages",
				"snacks",
				"other",
			],
			default: "other",
			index: true,
		},
		mealTypes: {
			type: [String],
			enum: ["breakfast", "lunch", "dinner", "snack", "dessert"],
			default: ["breakfast", "lunch", "dinner", "snack"],
		},
		image: {
			type: String,
			trim: true,
			default: "",
		},
		isCustom: {
			type: Boolean,
			default: false,
			index: true,
		},
		isVerified: {
			type: Boolean,
			default: false,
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

foodSchema.index({ name: "text", category: "text" });
foodSchema.index({ isCustom: 1, createdBy: 1 });
foodSchema.index(
	{ name: 1 },
	{ unique: true, partialFilterExpression: { isCustom: false } },
);
foodSchema.index(
	{ createdBy: 1, name: 1 },
	{ unique: true, partialFilterExpression: { isCustom: true } },
);

foodSchema.pre("save", function () {
	if (!this.isCustom) {
		this.createdBy = null;
	} else {
		this.isVerified = false;
	}
});

foodSchema.pre("findOneAndUpdate", function () {
	const update = this.getUpdate();
	if (!update) return;
	const target = update.$set || update;

	if (target.isCustom === false) {
		target.createdBy = null;
	} else if (target.isCustom === true) {
		target.isVerified = false;
	}
});

foodSchema.virtual("macrosSummary").get(function () {
	return {
		calories: this.calories,
		protein: this.protein,
		carbs: this.carbs,
		fats: this.fats,
	};
});

export const Food = mongoose.models.Food || mongoose.model("Food", foodSchema);
