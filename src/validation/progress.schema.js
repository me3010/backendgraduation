import Joi from "joi";

const ENERGY_LEVELS = ["Low", "Moderate", "High"];
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const createProgressSchema = Joi.object({
	weight: Joi.number().min(30).max(300).optional().messages({
		"number.base": "Weight must be a number",
		"number.min": "Weight must be at least 30 kg",
		"number.max": "Invalid weight",
	}),

	date: Joi.string().pattern(DATE_REGEX).trim().optional().messages({
		"string.pattern.base": "Date must be in YYYY-MM-DD format",
	}),

	energyLevel: Joi.string()
		.valid(...ENERGY_LEVELS)
		.default("Moderate")
		.messages({
			"any.only": "Energy level must be Low, Moderate, or High",
		}),

	notes: Joi.string().trim().max(500).allow("").default(""),

	photos: Joi.array().items(Joi.string().trim()).optional(),
}).unknown(false);
