import AsyncHandler from "express-async-handler";
import { HTTP_STATUS } from "../config/constants.js";
import { User } from "../models/index.js";
import { ApiResponse } from "../services/ApiResponse.js";
import { AppError } from "../services/appError.js";
import {
	deleteImages,
	uploadImages,
	getPublicId,
} from "../services/cloudinary.js";
import environment from "../config/environment.js";
import { getCursorPagination } from "../middlewares/Pagination.middleware.js";

export const createUser = AsyncHandler(async (req, res) => {
	const { email, avatar: avatarUrlFromJson, ...userData } = req.body;

	const exists = await User.findOne({ email }).lean().exec();
	if (exists) throw new AppError("User already exists.", HTTP_STATUS.CONFLICT);

	let finalAvatarUrl;

	if (environment.isDevelopment && avatarUrlFromJson) {
		finalAvatarUrl = avatarUrlFromJson;
	} else if (req.file) {
		const uploaded = await uploadImages([req.file.buffer], "user_avatars");
		if (uploaded?.[0]) finalAvatarUrl = uploaded[0].url;
	}

	const user = await User.create({
		email,
		...userData,
		...(finalAvatarUrl && { avatar: finalAvatarUrl }),
	});

	res
		.status(HTTP_STATUS.CREATED)
		.send(ApiResponse("User created successfully.", user));
});
///////////////////////////////////////////////////////
export const getUsers = AsyncHandler(async (req, res) => {
	const result = await getCursorPagination(User, req.query, {
		searchFields: ["name", "email"],
		allowedFilters: ["role", "isActive", "gender", "goal"],
		rangeFilters: ["age", "weight", "height"],
	});

	if (!result.data || result.data.length === 0) {
		throw new AppError("No users found in the system.", HTTP_STATUS.NOT_FOUND);
	}

	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("Users retrieved successfully.", result));
});
///////////////////////////////////////////////////
export const getUserById = AsyncHandler(async (req, res) => {
	const user = await User.findById(req.params.id).lean().exec();
	if (!user) throw new AppError("User not found.", HTTP_STATUS.NOT_FOUND);

	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("User retrieved successfully.", user));
});
/////////////////////////////////////////
const USER_ALLOWED_UPDATES = [
	"name",
	"age",
	"gender",
	"weight",
	"height",
	"activityLevel",
	"goal",
	"desiredWeight",
	"weeklyGoalPace",
	"paceCategory",
	"dailyCalorieGoal",
	"mainObstacles",
	"estimatedMonthsToGoal",
	"dietPreference",
	"personalAmbition",
	"addBurnedCaloriesToTarget",
	"carryOverCalories",
	"healthConditions",
	"healthConditionDetails",
	"heardAboutUs",
	"hasUsedBefore",
];

const NOTIFICATION_SUB_KEYS = [
	"breakfast",
	"lunch",
	"dinner",
	"snack",
	"dessert",
	"other",
	"logWeight",
];

const mergeNotificationsSettings = (
	currentSettings = {},
	incomingSettings = {},
) => {
	const currentObj =
		typeof currentSettings.toObject === "function"
			? currentSettings.toObject()
			: { ...currentSettings };

	const merged = {
		...currentObj,
		...(incomingSettings.enabled !== undefined && {
			enabled: incomingSettings.enabled,
		}),
		...(incomingSettings.mealReminders !== undefined && {
			mealReminders: incomingSettings.mealReminders,
		}),
	};

	for (const key of NOTIFICATION_SUB_KEYS) {
		if (incomingSettings[key] !== undefined) {
			merged[key] = {
				...(currentObj[key] || {}),
				...incomingSettings[key],
			};
		}
	}

	return merged;
};

export const updateUser = AsyncHandler(async (req, res) => {
	const { id } = req.params;
	const isAdmin = req.user.role === "admin";
	const isSelf = req.user._id.toString() === id;

	if (!isAdmin && !isSelf) {
		throw new AppError(
			"Not authorized to update this user.",
			HTTP_STATUS.FORBIDDEN,
		);
	}

	const user = await User.findById(id).exec();
	if (!user) throw new AppError("User not found.", HTTP_STATUS.NOT_FOUND);

	USER_ALLOWED_UPDATES.forEach((field) => {
		if (req.body[field] !== undefined) {
			user[field] = req.body[field];
		}
	});

	if (req.body.notificationsSettings !== undefined) {
		user.notificationsSettings = mergeNotificationsSettings(
			user.notificationsSettings,
			req.body.notificationsSettings,
		);
		user.markModified("notificationsSettings");
	}

	if (isAdmin) {
		if (req.body.role !== undefined) user.role = req.body.role;
		if (req.body.isVerified !== undefined)
			user.isVerified = req.body.isVerified;
		if (req.body.isActive !== undefined) user.isActive = req.body.isActive;
	}

	if (req.file) {
		const oldId = getPublicId(user.avatar);
		if (oldId) await deleteImages([oldId]).catch(() => {});

		const uploaded = await uploadImages([req.file.buffer], "user_avatars");
		if (uploaded?.[0]?.url) {
			user.avatar = uploaded[0].url;
		}
	} else if (
		environment.isDevelopment &&
		typeof req.body.avatar === "string" &&
		req.body.avatar.trim() !== ""
	) {
		user.avatar = req.body.avatar.trim();
	}

	await user.save();

	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("User updated successfully.", user));
});
////////////////////////////////////////////
export const deleteUser = AsyncHandler(async (req, res) => {
	const user = await User.findById(req.params.id).lean().exec();
	if (!user) throw new AppError("User not found.", HTTP_STATUS.NOT_FOUND);

	const oldId = getPublicId(user.avatar);
	if (oldId) await deleteImages([oldId]).catch(() => {});

	await User.findByIdAndDelete(req.params.id).exec();

	res.status(HTTP_STATUS.OK).send(ApiResponse("User deleted successfully."));
});
////////////////////////////////////////
export const getprofile = AsyncHandler(async (req, res) => {
	const userId = req.user._id;
	const user = await User.findById(userId).lean().exec();
	if (!user) {
		throw new AppError("User not found.", HTTP_STATUS.NOT_FOUND);
	}

	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("User profile retrieved successfully.", { user }));
});
////////////////////////////////////////
export const deleteAllUsers = AsyncHandler(async (_, res) => {
	const result = await User.deleteMany({ role: { $ne: "admin" } });

	res
		.status(HTTP_STATUS.OK)
		.send(
			ApiResponse(
				`Successfully deleted ${result.deletedCount} users from the system.`,
			),
		);
});
