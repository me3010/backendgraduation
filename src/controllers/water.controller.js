import AsyncHandler from "express-async-handler";
import { HTTP_STATUS } from "../config/constants.js";
import { getCursorPagination } from "../middlewares/Pagination.middleware.js";
import { Water } from "../models/index.js";
import { getCairoDateString } from "../models/water.model.js";
import { ApiResponse } from "../services/ApiResponse.js";
import { AppError } from "../services/appError.js";
export const addOrUpdateWater = AsyncHandler(async (req, res) => {
	const userId = req.user._id;
	const { amount, dailyGoal, date } = req.body;

	const targetDate = date || getCairoDateString();

	let waterLog = await Water.findOne({ user: userId, date: targetDate });

	let message = "Water intake recorded successfully.";

	if (waterLog) {
		const previousAmount = waterLog.amount;

		if (dailyGoal !== undefined) {
			waterLog.dailyGoal = dailyGoal;
		}

		const effectiveGoal = waterLog.dailyGoal;

		if (amount !== undefined) {
			waterLog.amount += amount;

			if (!Array.isArray(waterLog.logs)) {
				waterLog.logs = [];
			}
			waterLog.logs.push({ amount });

			if (previousAmount < effectiveGoal && waterLog.amount >= effectiveGoal) {
				message = "Congratulations! You have reached your daily water goal!";
			} else if (waterLog.amount > effectiveGoal) {
				message = "Great job! You have exceeded your daily water goal!";
			}
		}

		await waterLog.save();
	} else {
		const initialAmount = amount || 0;

		const payload = {
			user: userId,
			amount: initialAmount,
			date: targetDate,
			logs: amount ? [{ amount }] : [],
		};

		if (dailyGoal !== undefined) {
			payload.dailyGoal = dailyGoal;
		}

		waterLog = await Water.create(payload);

		if (initialAmount >= waterLog.dailyGoal) {
			message =
				"Congratulations! You reached your daily goal on the first try!";
		}
	}

	res.status(HTTP_STATUS.OK).send(ApiResponse(message, waterLog));
});
///////////////////////////////////
export const getMyWaterLogs = AsyncHandler(async (req, res) => {
	const userId = req.user._id;

	const result = await getCursorPagination(Water, req.query, {
		baseQuery: { user: userId },
		searchFields: ["date", "amount", "dailyGoal"],
		allowedFilters: ["date", "amount", "dailyGoal"],
		sortField: "date",
		sortOrder: "desc",
	});

	if (!result.data || result.data.length === 0) {
		throw new AppError(
			"You have not recorded any water intake yet.",
			HTTP_STATUS.NOT_FOUND,
		);
	}

	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("Water logs retrieved successfully.", result));
});
///////////////////////////////////////////////////////
export const deleteWaterLog = AsyncHandler(async (req, res) => {
	const userId = req.user._id;
	const { id } = req.params;

	const waterLog = await Water.findOne({ _id: id, user: userId }).exec();

	if (!waterLog) {
		throw new AppError(
			"Water log not found or unauthorized.",
			HTTP_STATUS.NOT_FOUND,
		);
	}

	await waterLog.deleteOne();

	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("Water log deleted successfully."));
});
////////////////////////
export const getAllWaterLogs = AsyncHandler(async (req, res) => {
	const result = await getCursorPagination(Water, req.query, {
		searchFields: ["date"],
		allowedFilters: ["user", "date"],
		rangeFilters: ["amount", "dailyGoal"],
		populate: {
			path: "user",
			select: "name email weight",
		},
	});

	if (!result.data || result.data.length === 0) {
		throw new AppError(
			"No water logs found in the system.",
			HTTP_STATUS.NOT_FOUND,
		);
	}

	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("All water logs retrieved successfully.", result));
});
