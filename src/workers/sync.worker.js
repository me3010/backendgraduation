import { Worker } from "bullmq";
import environment from "../config/environment.js"; // مسار الـ environment
import logger from "../services/logger.js";

export const createWorker = (queueName, processorFn, customOptions = {}) => {
	const worker = new Worker(queueName, processorFn, {
		connection: {
			url: environment.redisUrl,
			maxRetriesPerRequest: null,
		},
		concurrency: customOptions.concurrency || 5,
		...customOptions,
	});

	worker.on("completed", (job) => {
		logger.info(`[Worker: ${queueName}] Job ${job.id} completed successfully.`);
	});

	worker.on("failed", (job, err) => {
		logger.error({
			message: `[Worker: ${queueName}] Job ${job?.id} failed`,
			error: err.message,
			stack: err.stack,
		});
	});

	return worker;
};
