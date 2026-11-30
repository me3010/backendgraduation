import dotenv from "dotenv";

dotenv.config();

const environment = {
	port: Number(process.env.PORT || 5000),
	devAllowedOrigins: process.env.DEV_ALLOWED_ORIGINS
		? process.env.DEV_ALLOWED_ORIGINS.split(",")
				.map((s) => s.trim())
				.filter(Boolean)
		: ["http://localhost:3000", "http://localhost:5173"],
	prodAllowedOrigins: process.env.PROD_ALLOWED_ORIGINS
		? process.env.PROD_ALLOWED_ORIGINS.split(",")
				.map((s) => s.trim())
				.filter(Boolean)
		: [],
	nodeEnv: process.env.NODE_ENV || "development",
	host: process.env.HOST || "localhost",
	logLevel: process.env.LOG_LEVEL || "debug",
	mongodbUrl: process.env.MONGODB_URI,
	redisUrl: process.env.REDIS_URL,
	auth: {
		jwtAccessSecret: process.env.JWT_ACCESS_SECRET,
		jwtAccessExp: process.env.JWT_ACCESS_EXP || "15m",
		jwtRefreshSecret: process.env.JWT_SECRET_REFRESH,
		jwtRefreshExpDays: Number(process.env.JWT_REFRESH_EXP_DAYS || 7),
	},
	corsMaxAge: parseInt(process.env.CORS_MAX_AGE, 10) || 86400,
	OTP_TTL: parseInt(process.env.OTP_TTL, 10) || 300,
	brevo: {
		brevoApiKey: process.env.BREVO_API_KEY,
		senderName: process.env.BREVO_SENDER_NAME,
		senderEmail: process.env.BREVO_SENDER_EMAIL,
	},
	cloudinary: {
		cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME,
		cloudinaryApiKey: process.env.CLOUDINARY_API_KEY,
		cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET,
	},
	google: {
		clientId: process.env.GOOGLE_CLIENT_ID,
		clientSecret: process.env.GOOGLE_CLIENT_SECRET,
	},

	groq: {
		apiKey: process.env.GROQ_API_KEY,
		model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
	},
	aiVision: {
		baseUrl: process.env.AI_VISION_API_URL || "",
		apiKey: process.env.AI_VISION_API_KEY || "",
		timeoutMs: Number(process.env.AI_VISION_TIMEOUT_MS) || 60000,
	},
};

environment.isProduction = environment.nodeEnv === "production";
environment.isDevelopment = environment.nodeEnv === "development";

Object.freeze(environment);

export default environment;
