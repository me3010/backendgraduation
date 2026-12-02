import jwt from "jsonwebtoken";
import crypto from "crypto";

import { HTTP_STATUS } from "../config/constants.js";
import environment from "../config/environment.js";
import { User } from "../models/user.model.js";
import {
	generateTokenSchema,
	refreshTokenSchema,
} from "../validation/auth.schema.js";
import redisClient from "./redisClient.js";
import { AppError } from "../services/appError.js";

////////////////////////////////////////////

export const cleanUpDeadSessions = async (userId) => {
	const sessionIds = await redisClient.sMembers(`user:${userId}:sessions`);
	if (!sessionIds.length) return;

	const sessionKeys = sessionIds.map((sid) => `rt:${sid}`);
	const activeSessions = await redisClient.mGet(sessionKeys);

	const multi = redisClient.multi();
	sessionIds.forEach((sessionId, index) => {
		if (!activeSessions[index])
			multi.sRem(`user:${userId}:sessions`, sessionId);
	});
	await multi.exec();
};

/////////////////////////////////////////////////////////////////////

export const generateTokens = async (
	schemaPayload,
	existingSessionId = null,
) => {
	const { value, error: schemaError } =
		generateTokenSchema.validate(schemaPayload);
	if (schemaError) {
		throw new AppError(
			`Schema validation failed: ${schemaError.message}`,
			HTTP_STATUS.UNPROCESSABLE_ENTITY,
			{ cause: schemaError },
		);
	}

	const { userId, userRole, ip, userAgent } = value;

	const sessionId = existingSessionId || crypto.randomUUID();
	const tokenPayload = { _id: userId, role: userRole, sessionId };

	const accessToken = jwt.sign(tokenPayload, environment.auth.jwtAccessSecret, {
		expiresIn: environment.auth.jwtAccessExp,
	});

	const refreshToken = jwt.sign(
		tokenPayload,
		environment.auth.jwtRefreshSecret,
		{
			expiresIn: `${environment.auth.jwtRefreshExpDays}d`,
		},
	);

	const ttlInSeconds =
		Number(environment.auth.jwtRefreshExpDays) * 24 * 60 * 60;
	const sessionData = JSON.stringify({
		sessionId,
		userId,
		userRole,
		ip,
		userAgent,
		refreshToken,
	});

	const multi = redisClient.multi();
	multi.setEx(`rt:${sessionId}`, ttlInSeconds, sessionData);
	multi.sAdd(`user:${userId}:sessions`, sessionId);
	multi.expire(`user:${userId}:sessions`, ttlInSeconds);
	await multi.exec();

	await cleanUpDeadSessions(userId);

	return { accessToken, refreshToken };
};

/////////////////////////////////////////////////////////////////////

export const refreshTokens = async (schemaPayload) => {
	const { value, error: schemaError } =
		refreshTokenSchema.validate(schemaPayload);
	if (schemaError) {
		throw new AppError(
			`Schema validation failed: ${schemaError.message}`,
			HTTP_STATUS.UNPROCESSABLE_ENTITY,
			{ cause: schemaError },
		);
	}

	const {
		incomingRefreshToken: refreshToken,
		currentIp,
		currentUserAgent,
	} = value;

	let decodedIncoming;
	try {
		decodedIncoming = jwt.verify(
			refreshToken,
			environment.auth.jwtRefreshSecret,
		);
	} catch (error) {
		throw new AppError(
			"Invalid refresh token signature",
			HTTP_STATUS.UNAUTHORIZED,
			{
				cause: error,
			},
		);
	}

	const { sessionId, _id: userId } = decodedIncoming;

	const dataString = await redisClient.get(`rt:${sessionId}`);
	if (!dataString) {
		throw new AppError(
			"Invalid or expired refresh token",
			HTTP_STATUS.UNAUTHORIZED,
		);
	}

	const parsedData = JSON.parse(dataString);
	const { userAgent: storedUserAgent } = parsedData;

	if (
		storedUserAgent &&
		currentUserAgent &&
		storedUserAgent !== currentUserAgent
	) {
		await revokeSpecificSession(userId, sessionId);
		throw new AppError(
			"Suspicious activity detected. Please log in again.",
			HTTP_STATUS.UNAUTHORIZED,
		);
	}

	const user = await User.findById(userId);
	if (!user) {
		throw new AppError("User no longer exists", HTTP_STATUS.UNAUTHORIZED);
	}

	const newTokens = await generateTokens(
		{
			userId: user._id.toString(),
			userRole: user.role,
			ip: currentIp,
			userAgent: currentUserAgent,
		},
		sessionId,
	);

	return newTokens;
};

/////////////////////////////////////////////////////////////////////

export const revokeSpecificSession = async (userId, sessionId) => {
	const sessionKey = `rt:${sessionId}`;

	const sessionData = await redisClient.get(sessionKey);
	if (!sessionData) {
		return false;
	}

	if (userId) {
		const parsed = JSON.parse(sessionData);
		if (parsed.userId !== userId.toString()) {
			return false;
		}
	}

	const multi = redisClient.multi();
	multi.unlink(sessionKey);
	if (userId) {
		multi.sRem(`user:${userId}:sessions`, sessionId);
	}

	await multi.exec();
	return true;
};

/////////////////////////////////////////////////////////////////////

export const revokeUserSessions = async (userId) => {
	const sessionIds = await redisClient.sMembers(`user:${userId}:sessions`);
	if (!sessionIds.length) return;

	const multi = redisClient.multi();
	sessionIds.forEach((sessionId) => {
		multi.unlink(`rt:${sessionId}`);
	});

	multi.unlink(`user:${userId}:sessions`);
	await multi.exec();
};

/////////////////////////////////////////////////////////////////////
export const getAllSessions = async (userId) => {
	const sessionIds = await redisClient.sMembers(`user:${userId}:sessions`);
	if (!sessionIds.length) return [];

	const sessionKeys = sessionIds.map((sid) => `rt:${sid}`);
	const sessionDataStrings = await redisClient.mGet(sessionKeys);

	return sessionDataStrings
		.filter((data) => data !== null)
		.map((data) => {
			const { refreshToken: _refreshToken, ...safeSession } = JSON.parse(data);
			return safeSession;
		});
};

/////////////////////////////////////////////////////////////////////
export const revokeRefreshToken = async (userId, refreshToken) => {
	if (!refreshToken) return false;

	let sessionId = null;

	try {
		const decoded = jwt.verify(refreshToken, environment.auth.jwtRefreshSecret);
		sessionId = decoded?.sessionId;
	} catch {
		const decodedWithoutVerify = jwt.decode(refreshToken);
		sessionId = decodedWithoutVerify?.sessionId;
	}

	if (!sessionId) return false;

	return await revokeSpecificSession(userId, sessionId);
};
