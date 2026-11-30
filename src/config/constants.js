import environment from "./environment.js";
export const HTTP_STATUS = Object.freeze({
	OK: 200,
	CREATED: 201,
	NO_CONTENT: 204,
	BAD_REQUEST: 400,
	UNAUTHORIZED: 401,
	FORBIDDEN: 403,
	NOT_FOUND: 404,
	CONFLICT: 409,
	UNPROCESSABLE_ENTITY: 422,
	TOO_MANY_REQUESTS: 429,
	INTERNAL_ERROR: 500,
	GATEWAY_TIMEOUT: 504,
	BAD_GATEWAY: 502,
});

export const MODEL_OPTIONS = Object.freeze({
	timestamps: true,
	strict: true,
	strictQuery: true,
	toJSON: { virtuals: true },
	toObject: { virtuals: true },
});
export const COOKIE_OPTIONS = Object.freeze({
	httpOnly: true,
	secure: environment.isProduction,
	sameSite: environment.isProduction ? "none" : "lax",
	maxAge: environment.auth.jwtRefreshExpDays * 24 * 60 * 60 * 1000,
	path: "/",
});
