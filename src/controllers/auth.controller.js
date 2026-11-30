import AsyncHandler from "express-async-handler";
import { OAuth2Client } from "google-auth-library";
import { COOKIE_OPTIONS, HTTP_STATUS } from "../config/constants.js";
import environment from "../config/environment.js";
import { User } from "../models/index.js";
import {
	generateTokens,
	getAllSessions,
	refreshTokens,
	revokeRefreshToken,
	revokeSpecificSession,
	revokeUserSessions,
} from "../redis/jwtService.js";
import { generateSecureOtp, saveOtp, verifyOtp } from "../redis/otpService.js";
import { ApiResponse } from "../services/ApiResponse.js";
import { AppError } from "../services/appError.js";
import { passwordOtpHtml, registerOtpHtml } from "../services/htmlTemplates.js";
import { emailQueue } from "../queues/email.queue.js";
//up
export const register = AsyncHandler(async (req, res) => {
	const { name, email, password } = req.body;

	const exists = await User.findOne({ email }).lean().exec();
	if (exists) {
		return res
			.status(HTTP_STATUS.CONFLICT)
			.send(ApiResponse("User already exists."));
	}

	const otp = generateSecureOtp();
	await saveOtp({ email, otp, userData: { name, email, password } });

	await emailQueue.add("send-otp-email", {
		to: email,
		subject: "Verify Your Email - NutriWise",
		html: String(registerOtpHtml(otp)),
	});

	res
		.status(HTTP_STATUS.OK)
		.send(
			ApiResponse(
				"Verification OTP has been sent to your email. Please verify to complete registration.",
			),
		);
});

/////////////////////////////////////////////////
export const verifyRegisterOtp = AsyncHandler(async (req, res) => {
	const { email, otp } = req.body;
	const ip = req.ip;
	const userAgent = req.headers["user-agent"];

	const userData = await verifyOtp({ email, otp });

	if (!userData) {
		throw new AppError("Invalid or expired OTP.", HTTP_STATUS.BAD_REQUEST);
	}

	const normalizedEmail = email.trim().toLowerCase();
	const existingUser = await User.findOne({ email: normalizedEmail })
		.lean()
		.exec();

	if (existingUser) {
		return res
			.status(HTTP_STATUS.CONFLICT)
			.send(ApiResponse("User already exists."));
	}

	const user = new User({
		name: userData.name,
		email: normalizedEmail,
		password: userData.password,
		isVerified: true,
	});
	await user.save({ validateBeforeSave: false });

	const { accessToken, refreshToken } = await generateTokens({
		userId: user._id.toString(),
		userRole: user.role,
		ip,
		userAgent,
	});

	res.cookie("refreshToken", refreshToken, COOKIE_OPTIONS);

	res.status(HTTP_STATUS.CREATED).send(
		ApiResponse("Account created successfully.", {
			accessToken,
			_id: user._id.toString(),
			name: user.name,
			email: user.email,
		}),
	);
});
//////////////////////////////////////////////////

const googleClient = new OAuth2Client(environment.google.clientId);

export const googleLogin = AsyncHandler(async (req, res) => {
	const ip = req.ip;
	const userAgent = req.headers["user-agent"];

	let email, name, googleId;

	if (environment.isDevelopment && req.body.bypassGoogle) {
		if (!req.body.email) {
			throw new AppError(
				"Email is required for dev bypass.",
				HTTP_STATUS.BAD_REQUEST,
			);
		}
		email = req.body.email.trim().toLowerCase();
		name = req.body.name || "Test User";
		googleId = req.body.googleId || `mock_google_${email}`;
	} else {
		const { idToken } = req.body;

		if (!idToken) {
			throw new AppError(
				"Google ID token is required",
				HTTP_STATUS.BAD_REQUEST,
			);
		}

		let payload;
		try {
			const ticket = await googleClient.verifyIdToken({
				idToken,
				audience: environment.google.clientId,
			});
			payload = ticket.getPayload();
		} catch {
			throw new AppError(
				"Invalid or expired Google token.",
				HTTP_STATUS.UNAUTHORIZED,
			);
		}

		if (!payload?.email || !payload.email_verified) {
			throw new AppError(
				"Google account email is not verified.",
				HTTP_STATUS.UNAUTHORIZED,
			);
		}

		email = payload.email.trim().toLowerCase();
		name = payload.name;
		googleId = payload.sub;
	}

	let user = await User.findOne({ email });

	if (!user) {
		user = new User({
			name: name || "Google User",
			email,
			googleId,
			isVerified: true,
		});
		await user.save({ validateBeforeSave: false });
	} else {
		if (user.isActive === false) {
			throw new AppError(
				"This account has been deactivated.",
				HTTP_STATUS.FORBIDDEN,
			);
		}

		if (user.googleId && user.googleId !== googleId) {
			throw new AppError(
				"This email is already linked to another Google account.",
				HTTP_STATUS.CONFLICT,
			);
		}

		if (!user.googleId) {
			user.googleId = googleId;
			user.isVerified = true;
			if (!user.name && name) user.name = name;
			await user.save({ validateBeforeSave: false });
		}
	}

	const { accessToken, refreshToken } = await generateTokens({
		userId: user._id.toString(),
		userRole: user.role,
		ip,
		userAgent,
	});

	res.cookie("refreshToken", refreshToken, COOKIE_OPTIONS);

	res.status(HTTP_STATUS.OK).send(
		ApiResponse("Google authentication successful.", {
			accessToken,
			_id: user._id.toString(),
			name: user.name,
			email: user.email,
		}),
	);
});
/////////////////////////////////////////////////////

export const login = AsyncHandler(async (req, res) => {
	const { email, password } = req.body;
	const ip = req.ip;
	const userAgent = req.headers["user-agent"];
	const user = await User.findOne({ email }).select("+password").exec();

	if (!user) {
		throw new AppError(
			"Unable to log in. The email or password is incorrect.",
			HTTP_STATUS.UNAUTHORIZED,
		);
	}

	const isValid = await user.comparePassword(password);
	if (!isValid) {
		throw new AppError(
			"Unable to log in. The email or password is incorrect.",
			HTTP_STATUS.UNAUTHORIZED,
		);
	}

	const { accessToken, refreshToken } = await generateTokens({
		userId: user._id.toString(),
		userRole: user.role,
		ip,
		userAgent,
	});

	res.cookie("refreshToken", refreshToken, COOKIE_OPTIONS);

	res.status(HTTP_STATUS.OK).send(
		ApiResponse("Logged in successfully.", {
			accessToken,
		}),
	);
});
///////////////////////////////////////
// up
export const forgotPassword = AsyncHandler(async (req, res) => {
	const { email } = req.body;

	const exists = await User.findOne({ email }).lean().exec();
	const otp = generateSecureOtp();

	const successResponse = ApiResponse(
		"If an account exists, a password reset code has been sent to the email address provided.",
	);
	if (exists) {
		await saveOtp({ email, otp });

		await emailQueue.add("send-password-reset-email", {
			to: email,
			subject: "Reset Your Password",
			html: String(passwordOtpHtml(otp)),
		});
	}

	return res.status(HTTP_STATUS.OK).send(successResponse);
});
//////////////////////////////////////////////////////
export const verifyForgotPasswordOtp = AsyncHandler(async (req, res) => {
	const { email, otp, newPassword } = req.body;
	const ip = req.ip;
	const userAgent = req.headers["user-agent"];

	await verifyOtp({ email, otp });

	const user = await User.findOne({ email }).exec();
	if (!user) {
		throw new AppError("User not found.", HTTP_STATUS.NOT_FOUND);
	}

	user.password = newPassword;
	await user.save({ validateBeforeSave: false });
	await revokeUserSessions(user._id);

	const { accessToken, refreshToken } = await generateTokens({
		userId: user._id.toString(),
		userRole: user.role,
		ip,
		userAgent,
	});

	res.cookie("refreshToken", refreshToken, COOKIE_OPTIONS);

	res.status(HTTP_STATUS.OK).send(
		ApiResponse("Password reset successfully.", {
			_id: user._id.toString(),
			name: user.name,
			email: user.email,
			accessToken,
		}),
	);
});
////////////////////////////////////////
export const logout = AsyncHandler(async (req, res) => {
	const refreshToken = req.cookies?.refreshToken;
	const userId = req.user._id;
	if (!refreshToken) {
		return res
			.status(HTTP_STATUS.BAD_REQUEST)
			.send(ApiResponse("Already logged out or session does not exist."));
	}

	await revokeRefreshToken(userId, refreshToken);
	res.clearCookie("refreshToken", COOKIE_OPTIONS);

	res.status(HTTP_STATUS.OK).send(ApiResponse("Logged out successfully."));
});
///////////////////////////////////////////////////////
export const logoutAll = AsyncHandler(async (req, res) => {
	const userId = req.user._id;

	await revokeUserSessions(userId);
	res.clearCookie("refreshToken", COOKIE_OPTIONS);

	res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("Logged out from all devices successfully."));
});

////////////////////////////////////////////////////
export const refresh = AsyncHandler(async (req, res) => {
	const { refreshToken } = req.cookies || {};

	if (!refreshToken) {
		return res
			.status(HTTP_STATUS.UNAUTHORIZED)
			.send(ApiResponse("Refresh token not found. Please log in again."));
	}
	const currentIp = req.ip;
	const currentUserAgent = req.headers["user-agent"];

	const { accessToken: newAccessToken, refreshToken: newRefreshToken } =
		await refreshTokens({
			incomingRefreshToken: refreshToken,
			currentIp,
			currentUserAgent,
		});

	res.cookie("refreshToken", newRefreshToken, COOKIE_OPTIONS);

	return res.status(HTTP_STATUS.OK).send(
		ApiResponse("Token refreshed successfully.", {
			accessToken: newAccessToken,
		}),
	);
});
//////////////////////////////////////////
export const getSessions = AsyncHandler(async (req, res) => {
	const userId = req.user._id;
	const sessions = await getAllSessions(userId);

	if (!sessions || sessions.length === 0) {
		return res
			.status(HTTP_STATUS.NOT_FOUND)
			.send(ApiResponse("No active sessions found."));
	}
	return res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("Active sessions retrieved successfully.", sessions));
});

export const deleteSession = AsyncHandler(async (req, res) => {
	const userId = req.user._id;
	const { sessionId } = req.params;

	if (!userId || !sessionId) {
		return res
			.status(HTTP_STATUS.BAD_REQUEST)
			.send(ApiResponse("User ID and Session ID are required."));
	}

	const isRevoked = await revokeSpecificSession(userId, sessionId);

	if (!isRevoked) {
		return res
			.status(HTTP_STATUS.NOT_FOUND)
			.send(ApiResponse("Session not found or already revoked."));
	}

	return res
		.status(HTTP_STATUS.OK)
		.send(ApiResponse("Session revoked successfully."));
});
