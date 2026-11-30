import redisClient from "../redis/redisClient.js";
import logger from "../services/logger.js";

export const clearCache = (patternTemplate) => {
	return async (req, res, next) => {
		next();

		res.on("finish", async () => {
			if (res.statusCode >= 400) {
				return;
			}

			try {
				const resolvedPattern =
					typeof patternTemplate === "function"
						? patternTemplate(req)
						: patternTemplate;

				if (!resolvedPattern) return;

				const sanitizedPattern = resolvedPattern.trim();
				if (!sanitizedPattern) return;

				const cachePattern = `*${sanitizedPattern}*`;

				const keys = [];

				for await (const key of redisClient.scanIterator({
					MATCH: cachePattern,
					COUNT: 100,
				})) {
					if (key) {
						keys.push(typeof key === "string" ? key : String(key));
					}
				}

				if (keys.length > 0) {
					await redisClient.del(keys);
					logger.info({
						message: `Cache invalidated successfully for pattern: ${sanitizedPattern}`,
						count: keys.length,
						url: req.originalUrl,
					});
				}
			} catch (error) {
				logger.error({
					message: `Failed to clear cache for pattern: ${patternTemplate}`,
					error: error.message || error,
				});
			}
		});
	};
};
