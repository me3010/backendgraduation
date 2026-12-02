import AsyncHandler from "express-async-handler";
import { HTTP_STATUS } from "../config/constants.js";
import environment from "../config/environment.js";
import { getCursorPagination } from "../middlewares/Pagination.middleware.js";
import { Progress, User } from "../models/index.js";
import { syncDailyProgressStats } from "../models/progress.model.js";
import { getCairoDateString } from "../models/water.model.js";
import { ApiResponse } from "../services/ApiResponse.js";
import { AppError } from "../services/appError.js";
import {
	deleteImages,
	getPublicId,
	uploadImages,
} from "../services/cloudinary.js";

export const upsertProgress = AsyncHandler(async (req, res) => {
	const userId = req.user._id;
	const targetDate = req.body.date || getCairoDateString();

	const { weight, energyLevel, notes, photos: photosFromJson } = req.body;

	let uploadedPhotoUrls = [];
	if (
		environment.isDevelopment &&
		Array.isArray(photosFromJson) &&
		photosFromJson.length > 0
	) {
		uploadedPhotoUrls = photosFromJson.filter(Boolean);
	} else if (Array.isArray(req.files) && req.files.length > 0) {
		const buffers = req.files.map((file) => file.buffer);
		const uploaded = await uploadImages(buffers, "progress_photos");
		if (Array.isArray(uploaded)) {
			uploadedPhotoUrls = uploaded.map((item) => item?.url).filter(Boolean);
		}
	}

	let progress = await Progress.findOne({
		user: userId,
		date: targetDate,
	}).exec();

	if (!progress) {
		const user = await User.findById(userId).select("weight").lean().exec();
		const initialWeight = weight ?? user?.weight;

		if (!initialWeight) {
			throw new AppError(
				"Please provide weight or update your user profile weight.",
				HTTP_STATUS.BAD_REQUEST,
			);
		}

		progress = new Progress({
			user: userId,
			date: targetDate,
			weight: initialWeight,
			...(energyLevel !== undefined && { energyLevel }),
			...(notes !== undefined && { notes }),
			photos: uploadedPhotoUrls,
		});
	} else {
		if (weight !== undefined && weight !== null) {
			progress.weight = weight;
		}
		if (energyLevel !== undefined) {
			progress.energyLevel = energyLevel;
		}
		if (notes !== undefined) {
			progress.notes = notes;
		}
		if (uploadedPhotoUrls.length > 0) {
			progress.photos = Array.from(
				new Set([...(progress.photos || []), ...uploadedPhotoUrls]),
			);
		}
	}

	await progress.save();

	// مزامنة إحصائيات اليوم (خصوصاً waterMl من Water) عبر الدالة المركزية في الموديل
	progress = await syncDailyProgressStats(userId, targetDate);

	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("Progress recorded successfully.", progress));
});
///////////////////////////////////

export const getProgressHistory = AsyncHandler(async (req, res) => {
	const userId = req.user._id;

	const result = await getCursorPagination(Progress, req.query, {
		baseQuery: { user: userId },
		searchFields: ["date", "notes"],
		allowedFilters: ["energyLevel", "date"],
		rangeFilters: ["weight"],
		sortField: "date",
		sortOrder: "desc",
	});

	if (!result.data || result.data.length === 0) {
		throw new AppError("No progress history found.", HTTP_STATUS.NOT_FOUND);
	}

	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("Progress history retrieved successfully.", result));
});

///////////////////////////////////

export const getAllProgress = AsyncHandler(async (req, res) => {
	const result = await getCursorPagination(Progress, req.query, {
		searchFields: ["date", "notes"],
		allowedFilters: ["user", "energyLevel", "date"],
		rangeFilters: ["weight"],
		populate: {
			path: "user",
			select: "name email weight goal dailyCalorieGoal",
		},
	});

	if (!result.data || result.data.length === 0) {
		throw new AppError(
			"No progress records found in the system.",
			HTTP_STATUS.NOT_FOUND,
		);
	}

	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("All progress records retrieved successfully.", result));
});
///////////////////////////////////

export const getTodayProgress = AsyncHandler(async (req, res) => {
	const userId = req.user._id;
	const today = getCairoDateString();

	let progress = await Progress.findOne({ user: userId, date: today })
		.lean()
		.exec();

	if (!progress) {
		const user = await User.findById(userId).select("weight").lean().exec();
		if (!user?.weight) {
			throw new AppError(
				"Please update your profile weight first.",
				HTTP_STATUS.BAD_REQUEST,
			);
		}

		progress = await syncDailyProgressStats(userId, today);
	}

	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("Today progress retrieved successfully.", progress));
});
///////////////////////////////////

export const deleteProgress = AsyncHandler(async (req, res) => {
	const progress = await Progress.findById(req.params.id).lean().exec();
	if (!progress) {
		throw new AppError("Progress record not found.", HTTP_STATUS.NOT_FOUND);
	}

	const isAdmin = req.user.role === "admin";
	const isOwner = progress.user.toString() === req.user._id.toString();

	if (!isAdmin && !isOwner) {
		throw new AppError(
			"Not authorized to delete this record.",
			HTTP_STATUS.FORBIDDEN,
		);
	}

	if (progress.photos && progress.photos.length > 0) {
		const publicIds = progress.photos
			.map((url) => getPublicId(url))
			.filter(Boolean);
		if (publicIds.length > 0) await deleteImages(publicIds).catch(() => {});
	}

	await Progress.findByIdAndDelete(req.params.id).exec();

	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("Progress record deleted successfully."));
});
///////////////////////////////////

export const deleteAllProgress = AsyncHandler(async (_, res) => {
	const result = await Progress.deleteMany({});
	res
		.status(HTTP_STATUS.OK)
		.send(
			result.deletedCount > 0
				? ApiResponse(
						`Successfully deleted ${result.deletedCount} progress records.`,
					)
				: ApiResponse("No progress records found to delete."),
		);
});
