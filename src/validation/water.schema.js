import Joi from "joi";

const isValidCalendarDate = (value, helpers) => {
	const [year, month, day] = value.split("-").map(Number);
	const checkDate = new Date(Date.UTC(year, month - 1, day));

	if (
		checkDate.getUTCFullYear() !== year ||
		checkDate.getUTCMonth() !== month - 1 ||
		checkDate.getUTCDate() !== day
	) {
		return helpers.message("Invalid calendar date");
	}

	return value;
};

const waterAmountJoi = Joi.number().min(1).max(15000).messages({
	"number.base": "Water amount must be a number",
	"number.min": "Water amount must be at least 1ml",
	"number.max": "Water amount seems unusually high",
});

const waterDailyGoalJoi = Joi.number().min(500).max(20000).messages({
	"number.base": "Daily goal must be a number",
	"number.min": "Daily goal must be at least 500ml",
	"number.max": "Daily goal seems unusually high",
});

const waterDateJoi = Joi.string()
	.trim()
	.pattern(/^\d{4}-\d{2}-\d{2}$/)
	.custom(isValidCalendarDate, "Validate real calendar date")
	.messages({
		"string.pattern.base": "Date format must be YYYY-MM-DD",
	});

export const createWaterSchema = Joi.object({
	amount: waterAmountJoi.optional(),
	dailyGoal: waterDailyGoalJoi.optional(),
	date: waterDateJoi.optional(),
}).unknown(false);
