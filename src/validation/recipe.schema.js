import Joi from "joi";

const SERVING_UNITS = ["g", "ml", "piece", "cup", "tbsp", "tsp", "slice"];
const RECIPE_CATEGORIES = [
	"breakfast",
	"lunch",
	"dinner",
	"snack",
	"dessert",
	"other",
];

const ingredientSchema = Joi.object({
	food: Joi.string()
		.pattern(/^[0-9a-fA-F]{24}$/)
		.required()
		.messages({
			"string.pattern.base": "Invalid food ID format in ingredients",
			"any.required": "Food reference is required for each ingredient",
		}),
	amount: Joi.number().min(0.1).required().messages({
		"number.base": "Ingredient amount must be a number",
		"number.min": "Amount must be greater than 0",
		"any.required": "Ingredient amount is required",
	}),
	unit: Joi.string()
		.valid(...SERVING_UNITS)
		.lowercase()
		.trim()
		.required()
		.messages({
			"any.only": "Invalid ingredient unit",
			"string.empty": "Ingredient unit cannot be empty",
			"any.required": "Ingredient unit is required",
		}),
});

export const createRecipeSchema = Joi.object({
	name: Joi.string().trim().lowercase().min(2).max(140).required().messages({
		"string.empty": "Recipe name is required",
		"string.min": "Recipe name must be at least 2 characters",
		"string.max": "Recipe name cannot exceed 140 characters",
		"any.required": "Recipe name is required",
	}),

	description: Joi.string().trim().max(500).optional().allow(""),

	ingredients: Joi.array().items(ingredientSchema).min(1).required().messages({
		"array.min": "Recipe must contain at least one ingredient",
		"any.required": "Ingredients are required",
	}),

	servings: Joi.number().integer().min(1).default(1).messages({
		"number.min": "Servings must be at least 1",
	}),

	prepTime: Joi.number().min(0).default(0),

	cookTime: Joi.number().min(0).default(0),

	instructions: Joi.array().items(Joi.string().trim()).optional(),

	category: Joi.string()
		.valid(...RECIPE_CATEGORIES)
		.lowercase()
		.trim()
		.default("other")
		.messages({
			"any.only": "Invalid recipe category",
		}),

	isCustom: Joi.boolean().default(false),

	image: Joi.string().trim().allow("", null),
}).unknown(false);

export const updateRecipeSchema = createRecipeSchema
	.fork(Object.keys(createRecipeSchema.describe().keys), (schema) =>
		schema.optional(),
	)
	.min(1)
	.unknown(false);
