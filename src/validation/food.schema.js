import Joi from "joi";

const servingUnits = ["g", "ml", "piece", "cup", "tbsp", "tsp", "slice"];
const foodCategories = [
	"protein",
	"carbs",
	"fats",
	"fruits",
	"vegetables",
	"dairy",
	"beverages",
	"snacks",
	"other",
];
const mealTypesList = ["breakfast", "lunch", "dinner", "snack", "dessert"];

const altMeasureJoi = Joi.object({
	unit: Joi.string()
		.valid(...servingUnits)
		.lowercase()
		.trim()
		.required(),
	equivalentInServingUnit: Joi.number().min(0.1).required().messages({
		"number.min": "Equivalent amount must be greater than 0",
	}),
});

export const createFoodSchema = Joi.object({
	name: Joi.string().required().trim().lowercase().max(120).messages({
		"any.required": "Food name is required",
		"string.empty": "Food name cannot be empty",
	}),
	calories: Joi.number().required().min(0).messages({
		"any.required": "Calories are required",
		"number.min": "Calories cannot be negative",
	}),
	protein: Joi.number().required().min(0).messages({
		"any.required": "Protein is required",
		"number.min": "Protein cannot be negative",
	}),
	carbs: Joi.number().required().min(0).messages({
		"any.required": "Carbohydrates are required",
		"number.min": "Carbs cannot be negative",
	}),
	fats: Joi.number().required().min(0).messages({
		"any.required": "Fats are required",
		"number.min": "Fats cannot be negative",
	}),
	fiber: Joi.number().min(0).default(0),
	sugar: Joi.number().min(0).default(0),
	sodium: Joi.number().min(0).default(0),
	potassium: Joi.number().min(0).default(0),
	cholesterol: Joi.number().min(0).default(0),
	servingSize: Joi.number().required().min(0.1).default(100).messages({
		"any.required": "Serving size is required",
		"number.min": "Serving size must be greater than 0",
	}),
	servingUnit: Joi.string()
		.valid(...servingUnits)
		.lowercase()
		.trim()
		.default("g")
		.required(),
	altMeasures: Joi.array().items(altMeasureJoi).default([]),
	category: Joi.string()
		.valid(...foodCategories)
		.lowercase()
		.trim()
		.default("other"),
	mealTypes: Joi.array()
		.items(
			Joi.string()
				.valid(...mealTypesList)
				.lowercase()
				.trim(),
		)
		.default(["breakfast", "lunch", "dinner", "snack"]),
	image: Joi.string().trim().allow("", null),
	isCustom: Joi.boolean().default(false),
	isVerified: Joi.boolean().default(false),

	createdBy: Joi.string()
		.regex(/^[0-9a-fA-F]{24}$/)
		.allow(null),
}).unknown(false);

export const updateFoodSchema = createFoodSchema
	.fork(Object.keys(createFoodSchema.describe().keys), (schema) =>
		schema.optional(),
	)
	.min(1)
	.unknown(false);
