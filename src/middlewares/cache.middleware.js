import crypto from "crypto";
import redisClient from "../redis/redisClient.js";
import logger from "../services/logger.js";

export const cache = (durationInSeconds = 3600) => {
	return async (req, res, next) => {
		if (req.method !== "GET") {
			return next();
		}

		if (req.headers["cache-control"] === "no-cache") {
			res.setHeader("X-Cache", "BYPASS");
			return next();
		}

		try {
			const bodyHash = crypto
				.createHash("sha256")
				.update(JSON.stringify(req.body || {}))
				.digest("hex");

			const userId = req.user?._id ? `:${req.user._id}` : "";
			const key = `cache${userId}:${req.originalUrl}:${bodyHash}`;

			const cachedResponse = await redisClient.get(key);
			if (cachedResponse) {
				const { statusCode, body } = JSON.parse(cachedResponse);
				res.setHeader("X-Cache", "HIT");
				res.status(statusCode);
				res.setHeader("Content-Type", "application/json");
				return res.send(body);
			}

			res.setHeader("X-Cache", "MISS");

			const originalSend = res.send.bind(res);
			const originalJson = res.json.bind(res);

			let isCached = false;

			const captureAndCacheResponse = (body) => {
				if (isCached) return;
				isCached = true;

				if (res.statusCode < 200 || res.statusCode >= 300) {
					return;
				}

				let parsedBody = body;
				if (typeof body === "string") {
					try {
						parsedBody = JSON.parse(body);
					} catch {
						parsedBody = body;
					}
				}

				const cacheData = JSON.stringify({
					statusCode: res.statusCode,
					body: parsedBody,
				});

				redisClient
					.setEx(key, durationInSeconds, cacheData)
					.catch((error) =>
						logger.error({ message: "Redis cache set error", error }),
					);
			};

			res.json = (body) => {
				captureAndCacheResponse(body);
				return originalJson(body);
			};

			res.send = (body) => {
				captureAndCacheResponse(body);
				return originalSend(body);
			};

			next();
		} catch (error) {
			logger.error({ message: "Cache middleware error", error });
			next();
		}
	};
};
