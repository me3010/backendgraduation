import logger from "../services/logger.js";
import { sendEmail } from "../services/sendEmail.js";
import { createWorker } from "./sync.worker.js";

const emailWorker = createWorker(
	"email-queue",
	async (job) => {
		const { email, title, body, to, subject, html } = job.data;

		const recipient = to || email;
		const mailSubject = subject || title;
		const mailHtml =
			html ||
			`<div style="font-family: Arial; padding: 20px;"><h2>${title}</h2><p>${body}</p></div>`;

		logger.info(
			`[Email Worker] Processing job ID: ${job.id} for recipient: ${recipient}`,
		);

		await sendEmail({ to: recipient, subject: mailSubject, html: mailHtml });

		logger.info(`[Email Worker] Email sent successfully for job ID: ${job.id}`);
	},
	{ concurrency: 5 },
);

export default emailWorker;
