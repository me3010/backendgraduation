import mongoose from "mongoose";
import { MODEL_OPTIONS } from "../config/constants.js";

export const getCairoDateString = (date = new Date()) => {
	return new Intl.DateTimeFormat("en-CA", {
		timeZone: "Africa/Cairo",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).format(date);
};

export const calculateWaterDailyGoal = (weightKg) => {
	if (!weightKg || Number.isNaN(Number(weightKg))) return 3000;
	return Math.max(Math.round(Number(weightKg) * 35), 500);
};

const waterLogEntrySchema = new mongoose.Schema(
	{
		amount: {
			type: Number,
			required: [true, "Log amount is required"],
			min: [1, "Log amount must be at least 1ml"],
		},
		recordedAt: {
			type: Date,
			default: Date.now,
		},
	},
	{ _id: false },
);

const waterSchema = new mongoose.Schema(
	{
		user: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "User",
			required: [true, "User reference is required"],
			index: true,
		},
		amount: {
			type: Number,
			required: [true, "Water amount is required"],
			min: [0, "Water amount cannot be negative"],
			default: 0,
		},
		dailyGoal: {
			type: Number,
			default: 3000,
			min: [500, "Daily goal must be at least 500ml"],
		},
		date: {
			type: String,
			required: [true, "Date is required"],
			default: () => getCairoDateString(),
			trim: true,
		},
		logs: {
			type: [waterLogEntrySchema],
			default: [],
		},
	},
	{
		...MODEL_OPTIONS,
		toJSON: {
			virtuals: true,
			transform: (_, ret) => {
				delete ret.__v;
				return ret;
			},
		},
		toObject: { virtuals: true },
	},
);

waterSchema.index({ user: 1, date: 1 }, { unique: true });

waterSchema.pre("validate", async function () {
	if (
		this.isNew &&
		this.user &&
		(this.dailyGoal === undefined || this.dailyGoal === null)
	) {
		const UserModel = mongoose.models.User;
		if (UserModel) {
			const userDoc = await UserModel.findById(this.user)
				.select("weight")
				.lean();
			if (userDoc?.weight) {
				this.dailyGoal = calculateWaterDailyGoal(userDoc.weight);
			}
		}
	}
});
const syncWaterToProgress = async (doc, deleted = false) => {
	if (!doc?.user || !doc?.date) return;
	const ProgressModel = mongoose.models.Progress;
	const UserModel = mongoose.models.User;
	if (!ProgressModel) return;

	const waterMl = deleted ? 0 : doc.amount || 0;
	const userDoc = UserModel
		? await UserModel.findById(doc.user).select("weight").lean()
		: null;

	await ProgressModel.findOneAndUpdate(
		{ user: doc.user, date: doc.date },
		{
			$set: { "dailyStats.waterMl": waterMl },
			$setOnInsert: {
				user: doc.user,
				date: doc.date,
				weight: userDoc?.weight || 70,
			},
		},
		{
			upsert: true,
			setDefaultsOnInsert: true,
			skipUserSync: true,
		},
	).catch(() => {});
};

waterSchema.post("save", async (doc) => {
	await syncWaterToProgress(doc, false);
});

waterSchema.post("findOneAndUpdate", async (doc) => {
	if (doc) await syncWaterToProgress(doc, false);
});

waterSchema.post("findOneAndDelete", async (doc) => {
	if (doc) await syncWaterToProgress(doc, true);
});
waterSchema.virtual("percentage").get(function () {
	if (!this.dailyGoal || this.dailyGoal === 0) return 0;
	const percent = (this.amount / this.dailyGoal) * 100;
	return Math.min(Math.round(percent * 10) / 10, 100);
});

export const Water =
	mongoose.models.Water || mongoose.model("Water", waterSchema);
