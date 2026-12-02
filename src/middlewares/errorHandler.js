import { HTTP_STATUS } from "../config/constants.js";
import environment from "../config/environment.js";
import { AppError } from "../services/appError.js";
import logger from "./../services/logger.js";

////////////////////////////////////////////////
const errorHandler = (err, req, res, _next) => {
	let error = err;

	if (error.name === "CastError") {
		error = new AppError(
			`Invalid ${error.path}: ${error.value}`,
			HTTP_STATUS.BAD_REQUEST,
		);
	}
	if (error.code === 11000) {
		const field = Object.keys(error.keyValue || {})[0] || "Field";
		error = new AppError(
			`Duplicate value for field: ${field}. Please use another value.`,
			HTTP_STATUS.CONFLICT,
		);
	}

	if (error.code === "LIMIT_FILE_SIZE") {
		error = new AppError(
			"File size is too large. Max limit is 10MB.",
			HTTP_STATUS.UNPROCESSABLE_ENTITY,
		);
	}
	if (error.name === "TokenExpiredError") {
		error = new AppError(
			"Token has expired. Please log in again.",
			HTTP_STATUS.UNAUTHORIZED,
		);
	}
	if (error.name === "JsonWebTokenError") {
		error = new AppError(
			"Invalid token. Please log in again.",
			HTTP_STATUS.UNAUTHORIZED,
		);
	}

	if (error.code === "LIMIT_FILE_COUNT") {
		error = new AppError(
			"Too many files. Max limit is 5 files.",
			HTTP_STATUS.UNPROCESSABLE_ENTITY,
		);
	}
	if (error.code === "LIMIT_UNEXPECTED_FILE") {
		error = new AppError(
			`Unexpected file field: ${error.field}.`,
			HTTP_STATUS.UNPROCESSABLE_ENTITY,
		);
	}
	const statusCode = error.statusCode || HTTP_STATUS.INTERNAL_ERROR;
	const isOperational = error.isOperational || false;
	const message =
		environment.isDevelopment || isOperational
			? error.message
			: "Internal Server Error";

	logger.error({
		message: error.message || "No message provided",
		statusCode,
		url: req.originalUrl,
		method: req.method,
		stack: error.stack,
	});

	res.status(statusCode).send({
		success: false,
		message,
		...(environment.isDevelopment && { stack: error.stack }),
	});
};

export default errorHandler;
