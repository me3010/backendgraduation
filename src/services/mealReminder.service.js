import cron from "node-cron";
import { User } from "../models/index.js";
import { emailQueue } from "../queues/email.queue.js";
import logger from "../services/logger.js";

const MEAL_CONFIGS = {
	breakfast: {
		title: "Breakfast Time! 🍳",
		body: "Rise and shine! Don’t forget to log your breakfast and kickstart your daily goals.",
	},
	lunch: {
		title: "Lunch Break! 🥗",
		body: "Fuel your afternoon! Take a moment to log your lunch and stay on track.",
	},
	dinner: {
		title: "Dinner Time! 🌙",
		body: "Wind down with a healthy meal. Remember to log your dinner progress.",
	},
	snack: {
		title: "Healthy Snack Reminder! 🍎",
		body: "Had a bite to eat? Keep your nutrition log accurate by recording your snack.",
	},
	dessert: {
		title: "Treat Time! 🍰",
		body: "Enjoying something sweet? Log your dessert to keep your macro balance in check.",
	},
	other: {
		title: "Meal Reminder 🍽️",
		body: "You have a scheduled meal check-in right now. Keep your progress updated!",
	},
};

const buildReminderHtml = ({ title, body }) => `
  <div style="font-family: Arial, sans-serif; padding: 20px; color: #222;">
    <h2>${title}</h2>
    <p>${body}</p>
  </div>
`;

export const getCurrentTimeInCairo = (date = new Date()) =>
	date.toLocaleTimeString("en-US", {
		hour: "2-digit",
		minute: "2-digit",
		hour12: true,
		timeZone: "Africa/Cairo",
	});

export const dispatchDueMealReminders = async (
	currentTime = getCurrentTimeInCairo(),
) => {
	const mealKeys = Object.keys(MEAL_CONFIGS);

	const timeConditions = mealKeys.map((mealKey) => ({
		[`notificationsSettings.${mealKey}.enabled`]: true,
		[`notificationsSettings.${mealKey}.time`]: currentTime,
	}));

	const usersToNotify = await User.find({
		"notificationsSettings.enabled": true,
		"notificationsSettings.mealReminders": true,
		email: { $exists: true, $ne: null },
		$or: timeConditions,
	})
		.select("_id email notificationsSettings")
		.lean();

	if (!usersToNotify?.length) {
		return { dispatchedCount: 0, time: currentTime };
	}

	const allJobs = [];

	for (const user of usersToNotify) {
		for (const mealKey of mealKeys) {
			const mealSetting = user.notificationsSettings?.[mealKey];
			if (mealSetting?.enabled && mealSetting?.time === currentTime) {
				const config = MEAL_CONFIGS[mealKey];
				allJobs.push({
					name: `send-${mealKey}-email-reminder`,
					data: {
						userId: user._id.toString(),
						to: user.email,
						subject: `${config.title} - NutriWise`,
						html: buildReminderHtml(config),
					},
				});
			}
		}
	}

	if (allJobs.length > 0) {
		await emailQueue.addBulk(allJobs);
		logger.info(
			`[MealReminderService] Dispatched ${allJobs.length} email jobs at ${currentTime}.`,
		);
	}

	return { dispatchedCount: allJobs.length, time: currentTime };
};

let isReminderCronStarted = false;

export const startNotificationCron = () => {
	if (isReminderCronStarted) return;
	isReminderCronStarted = true;

	cron.schedule(
		"* * * * *",
		async () => {
			try {
				const nowTime = getCurrentTimeInCairo();
				logger.info(`[MealReminderService] Cron tick at ${nowTime}`);
				const result = await dispatchDueMealReminders(nowTime);
				logger.info(
					`[MealReminderService] Dispatch result: ${JSON.stringify(result)}`,
				);
			} catch (err) {
				logger.error(
					`[MealReminderService] Failed to dispatch due meal reminders: ${err.message}`,
				);
			}
		},
		{
			timezone: "Africa/Cairo",
		},
	);

	logger.info(
		"[MealReminderService] Meal reminder cron scheduled (every minute, Africa/Cairo).",
	);
};
