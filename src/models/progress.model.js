import mongoose from "mongoose";
import { MODEL_OPTIONS } from "../config/constants.js";
import { getCairoDateString } from "./water.model.js";

const NUTRITION_FIELDS = [
	"calories",
	"protein",
	"carbs",
	"fats",
	"sugar",
	"fiber",
	"sodium",
	"potassium",
	"cholesterol",
];

const progressSchema = new mongoose.Schema(
	{
		user: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "User",
			required: true,
			index: true,
		},
		weight: {
			type: Number,
			required: [true, "Weight is required"],
			min: [30, "Weight must be at least 30 kg"],
			max: [300, "Invalid weight"],
		},
		date: {
			type: String,
			required: true,
			default: () => getCairoDateString(),
			trim: true,
		},
		dailyStats: {
			calories: { type: Number, default: 0, min: 0 },
			protein: { type: Number, default: 0, min: 0 },
			carbs: { type: Number, default: 0, min: 0 },
			fats: { type: Number, default: 0, min: 0 },
			waterMl: { type: Number, default: 0, min: 0 },
			sugar: { type: Number, default: 0, min: 0 },
			fiber: { type: Number, default: 0, min: 0 },
			sodium: { type: Number, default: 0, min: 0 },
			potassium: { type: Number, default: 0, min: 0 },
			cholesterol: { type: Number, default: 0, min: 0 },
		},
		energyLevel: {
			type: String,
			enum: ["Low", "Moderate", "High"],
			default: "Moderate",
		},
		notes: {
			type: String,
			trim: true,
			default: "",
		},
		photos: [
			{
				type: String,
				trim: true,
			},
		],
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

progressSchema.index({ user: 1, date: 1 }, { unique: true });

progressSchema.pre("validate", async function () {
	if (this.isNew && this.user) {
		const UserModel = mongoose.models.User;
		const WaterModel = mongoose.models.Water;

		if ((this.weight === undefined || this.weight === null) && UserModel) {
			const userDoc = await UserModel.findById(this.user)
				.select("weight")
				.lean();
			if (userDoc?.weight) {
				this.weight = userDoc.weight;
			}
		}

		if (WaterModel && this.date) {
			const waterDoc = await WaterModel.findOne({
				user: this.user,
				date: this.date,
			})
				.select("amount")
				.lean();

			this.dailyStats = {
				...(this.dailyStats || {}),
				waterMl: waterDoc?.amount || 0,
			};
		}
	}
});

progressSchema.pre("save", function () {
	this.$locals.weightModified = this.isModified("weight");
});

progressSchema.post("save", async (doc) => {
	if (doc.$locals?.skipUserSync) return;
	if (!doc.$locals?.weightModified || !doc.weight) return;

	const UserModel = mongoose.models.User;
	if (!UserModel) return;

	const userDoc = await UserModel.findById(doc.user);
	if (userDoc && userDoc.weight !== doc.weight) {
		userDoc.weight = doc.weight;
		userDoc.$locals = { ...(userDoc.$locals || {}), skipProgressSync: true };
		await userDoc.save().catch(() => {});
	}
});

progressSchema.post("findOneAndUpdate", async function (doc) {
	if (!doc || this.getOptions()?.skipUserSync) return;
	const update = this.getUpdate() || {};
	const newWeight = update.weight ?? update.$set?.weight;
	if (newWeight === undefined) return;

	const UserModel = mongoose.models.User;
	if (!UserModel) return;

	const userDoc = await UserModel.findById(doc.user);
	if (userDoc && userDoc.weight !== newWeight) {
		userDoc.weight = newWeight;
		userDoc.$locals = { ...(userDoc.$locals || {}), skipProgressSync: true };
		await userDoc.save().catch(() => {});
	}
});

export const syncDailyProgressStats = async (
	userId,
	date = getCairoDateString(),
	nutritionTotals = null,
) => {
	const ProgressModel =
		mongoose.models.Progress || mongoose.model("Progress", progressSchema);
	const UserModel = mongoose.models.User;
	const WaterModel = mongoose.models.Water;

	const [userDoc, waterDoc] = await Promise.all([
		UserModel ? UserModel.findById(userId).select("weight").lean() : null,
		WaterModel
			? WaterModel.findOne({ user: userId, date }).select("amount").lean()
			: null,
	]);

	const setPayload = {
		"dailyStats.waterMl": waterDoc?.amount || 0,
	};

	if (nutritionTotals && typeof nutritionTotals === "object") {
		NUTRITION_FIELDS.forEach((field) => {
			const rawVal = Number(nutritionTotals[field] ?? 0);
			setPayload[`dailyStats.${field}`] = Number.isFinite(rawVal)
				? Math.max(0, Math.round(rawVal * 10) / 10)
				: 0;
		});
	}

	const updateQuery = {
		$set: setPayload,
		$setOnInsert: {
			user: userId,
			date,
			weight: userDoc?.weight || 70,
		},
	};

	return ProgressModel.findOneAndUpdate({ user: userId, date }, updateQuery, {
		new: true,
		upsert: true,
		setDefaultsOnInsert: true,
		skipUserSync: true,
	});
};

export const Progress =
	mongoose.models.Progress || mongoose.model("Progress", progressSchema);
