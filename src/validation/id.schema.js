import Joi from "joi";

const objectIdSchema = Joi.alternatives()
	.try(Joi.string().hex().length(24), Joi.object())
	.required()
	.messages({
		"alternatives.types": "Invalid ID format",
		"any.required": "ID is required",
	});

export default objectIdSchema;
