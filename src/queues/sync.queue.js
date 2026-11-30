import { Queue } from "bullmq";
import redisConnection from "../redis/redisClient.js";

const DEFAULT_JOB_OPTIONS = {
	attempts: 3,
	backoff: {
		type: "exponential",
		delay: 2000,
	},
	removeOnComplete: true,
	removeOnFail: false,
};

export const createQueue = (queueName, customJobOptions = {}) => {
	return new Queue(queueName, {
		connection: redisConnection,
		defaultJobOptions: {
			...DEFAULT_JOB_OPTIONS,
			...customJobOptions,
		},
	});
};
