import crypto from "crypto";
import { HTTP_STATUS } from "../config/constants.js";
import redisClient from "../redis/redisClient.js";
import { AppError } from "../services/appError.js";
import logger from "../services/logger.js";

export const withLock = (getKeyFn, ttlMs = 3000) => {
	return async (req, res, next) => {
		const lockKey = `lock:${getKeyFn(req)}`;
		const lockValue = crypto.randomBytes(16).toString("hex");

		try {
			const result = await redisClient.set(lockKey, lockValue, {
				PX: ttlMs,
				NX: true,
			});

			if (result !== "OK") {
				logger.warn(`Concurrent request blocked for key: ${lockKey}`);
				return next(
					new AppError(
						"Operation is currently in progress, please wait and do not repeat the request.",
						HTTP_STATUS.CONFLICT,
					),
				);
			}

			let released = false;
			const releaseLock = async () => {
				if (released) return;
				released = true;

				const luaScript = `
          if redis.call("get", KEYS[1]) == ARGV[1] then
              return redis.call("del", KEYS[1])
          else
              return 0
          end
        `;

				try {
					await redisClient.eval(luaScript, {
						keys: [lockKey],
						arguments: [lockValue],
					});
				} catch (err) {
					logger.error({
						message: "Failed to release Redis lock",
						error: err,
						lockKey,
					});
				}
			};

			res.on("finish", releaseLock);
			res.on("close", releaseLock);

			res.locals.releaseLock = releaseLock;

			next();
		} catch (error) {
			logger.error({ message: "Distributed Lock Error", error, lockKey });
			next();
		}
	};
};
