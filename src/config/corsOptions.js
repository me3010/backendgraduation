import { AppError } from "../services/appError.js";
import { HTTP_STATUS } from "./constants.js";
import environment from "./environment.js";

const allowedOrigins = environment.isProduction
	? new Set(
			environment.prodAllowedOrigins
				.map((origin) => origin.trim())
				.filter(Boolean),
		)
	: new Set(
			environment.devAllowedOrigins
				.map((origin) => origin.trim())
				.filter(Boolean),
		);

export const corsOptions = Object.freeze({
	origin: (origin, cb) => {
		if (allowedOrigins.has(origin) || !origin) return cb(null, true);
		else
			return cb(
				new AppError("Not allowed by CORS", HTTP_STATUS.FORBIDDEN),
				false,
			);
	},
	methods: ["POST", "GET", "PATCH", "PUT", "DELETE"],
	allowedHeaders: [
		"Content-Type",
		"Authorization",
		"X-Requested-With",
		"user-agent",
	],
	credentials: true,
	optionsSuccessStatus: HTTP_STATUS.OK,
	maxAge: environment.corsMaxAge,
});
