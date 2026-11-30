import { rateLimit } from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import redisClient from "../redis/redisClient.js";

export const authLimiter = rateLimit({
	store: new RedisStore({
		sendCommand: async (...args) => {
			if (!redisClient.isOpen) {
				await redisClient.connect();
			}
			return redisClient.sendCommand(args);
		},
		prefix: "rl:auth:",
	}),
	windowMs: 15 * 60 * 1000,

	max: 5,
	message: {
		success: false,
		message: "Too many attempts. Please try again in 15 minutes.",
	},
	standardHeaders: true,
	legacyHeaders: false,
});
