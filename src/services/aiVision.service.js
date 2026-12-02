import { HTTP_STATUS } from "../config/constants.js";
import environment from "../config/environment.js";
import { AppError } from "./appError.js";

const buildMockPlateAnalysis = (plateId = "flat_large") => ({
	items: [
		{
			id: 0,
			label: "koshary",
			label_ar: "كشري",
			confidence: 0.91,
			top3: [
				{ label: "koshary", confidence: 0.91 },
				{ label: "fried_rice", confidence: 0.04 },
				{ label: "spaghetti_bolognese", confidence: 0.02 },
			],
			box: [120, 80, 410, 360],
			color: "#3B82F6",
			outline: [
				[132, 95],
				[210, 84],
				[355, 102],
				[402, 230],
				[330, 352],
				[150, 340],
			],
			area_cm2: 210.5,
			thickness_cm: 3.1,
			weight_g: 320,
			display: {
				quantity: 1.5,
				unit_en: "medium plate",
				unit_ar: "طبق متوسط",
			},
			units: [
				{
					unit_en: "medium plate",
					unit_ar: "طبق متوسط",
					grams: 200,
					is_default: true,
				},
				{
					unit_en: "large plate",
					unit_ar: "طبق كبير",
					grams: 400,
					is_default: false,
				},
			],
			nutrition: {
				kcal: 480,
				protein_g: 16,
				carbs_g: 90,
				fat_g: 8,
			},
		},
	],
	total: {
		kcal: 480,
		protein_g: 16,
		carbs_g: 90,
		fat_g: 8,
	},
	annotated_image: "",
	plate: {
		plate_id: plateId,
		type: "flat",
		diameter_cm: 25,
		detected: true,
	},
	warnings: [],
	model_version: "mock-v1.0.0",
});

const fetchWithTimeout = async (url, options = {}, timeoutMs = 60000) => {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	try {
		return await fetch(url, { ...options, signal: controller.signal });
	} catch (err) {
		if (err.name === "AbortError") {
			throw new AppError(
				"AI Vision service timed out. Please try again.",
				HTTP_STATUS.GATEWAY_TIMEOUT || 504,
			);
		}
		throw new AppError(
			`Failed to connect to AI Vision service: ${err.message}`,
			HTTP_STATUS.BAD_GATEWAY || 502,
		);
	} finally {
		clearTimeout(timer);
	}
};

export const analyzePlateWithAiVision = async ({
	fileBuffer,
	mimeType,
	fileName = "meal.jpg",
	plateId = "flat_large",
	fillLevel,
}) => {
	const { baseUrl, apiKey, timeoutMs } = environment.aiVision || {};

	if (!baseUrl) {
		return buildMockPlateAnalysis(plateId);
	}

	const formData = new FormData();
	const blob = new Blob([fileBuffer], { type: mimeType || "image/jpeg" });
	formData.append("image", blob, fileName);
	formData.append("plate_id", plateId);
	if (fillLevel !== undefined && fillLevel !== null && fillLevel !== "") {
		formData.append("fill_level", String(fillLevel));
	}

	const response = await fetchWithTimeout(
		`${baseUrl.replace(/\/$/, "")}/analyze`,
		{
			method: "POST",
			headers: {
				"X-API-Key": apiKey,
			},
			body: formData,
		},
		timeoutMs,
	);

	const data = await response.json().catch(() => ({}));

	if (!response.ok) {
		const errPayload = data?.error || {};
		const error = new AppError(
			errPayload.message_en || "Photo rejected or AI analysis failed.",
			response.status,
		);
		error.code = errPayload.code || "AI_VISION_ERROR";
		error.messageAr =
			errPayload.message_ar || "تعذر تحليل الصورة، حاول مرة أخرى.";
		throw error;
	}

	return data;
};

export const recalculateItemWithAiVision = async ({ label, weight_g }) => {
	const { baseUrl, apiKey, timeoutMs } = environment.aiVision || {};

	if (!baseUrl) {
		const ratio = Number(weight_g || 100) / 100;
		return {
			kcal: Math.round(150 * ratio),
			protein_g: Math.round(5 * ratio * 10) / 10,
			carbs_g: Math.round(28 * ratio * 10) / 10,
			fat_g: Math.round(2.5 * ratio * 10) / 10,
		};
	}

	const response = await fetchWithTimeout(
		`${baseUrl.replace(/\/$/, "")}/recalculate`,
		{
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"X-API-Key": apiKey,
			},
			body: JSON.stringify({ label, weight_g: Number(weight_g) }),
		},
		timeoutMs,
	);

	const data = await response.json().catch(() => ({}));

	if (!response.ok) {
		const errPayload = data?.error || {};
		const error = new AppError(
			errPayload.message_en || "Failed to recalculate nutrition.",
			response.status,
		);
		error.code = errPayload.code || "RECALCULATE_ERROR";
		error.messageAr =
			errPayload.message_ar || "حدث خطأ أثناء إعادة حساب السعرات.";
		throw error;
	}

	return data;
};

export const searchAiVisionFoods = async (query = "") => {
	const { baseUrl, apiKey, timeoutMs } = environment.aiVision || {};

	if (!baseUrl) {
		return [
			{
				label: "koshary",
				label_ar: "كشري",
				units: [
					{
						unit_en: "medium plate",
						unit_ar: "طبق متوسط",
						grams: 200,
						is_default: true,
					},
				],
			},
		];
	}

	const url = `${baseUrl.replace(/\/$/, "")}/foods?q=${encodeURIComponent(query)}`;
	const response = await fetchWithTimeout(
		url,
		{
			method: "GET",
			headers: { "X-API-Key": apiKey },
		},
		timeoutMs,
	);

	const data = await response.json().catch(() => []);
	if (!response.ok) {
		throw new AppError(
			"Failed to fetch foods from AI service.",
			response.status,
		);
	}
	return data;
};

export const getAiVisionPlates = async () => {
	const { baseUrl, apiKey, timeoutMs } = environment.aiVision || {};

	if (!baseUrl) {
		return [
			{
				plate_id: "flat_large",
				name_en: "Large flat plate",
				name_ar: "طبق مسطح كبير",
				type: "flat",
				diameter_cm: 25,
				volume_ml: null,
				photo_url: "/static/plates/flat_large.jpg",
			},
			{
				plate_id: "flat_small",
				name_en: "Small plate",
				name_ar: "طبق صغير",
				type: "flat",
				diameter_cm: 19,
				volume_ml: null,
				photo_url: "/static/plates/flat_small.jpg",
			},
			{
				plate_id: "deep_plate",
				name_en: "Deep plate",
				name_ar: "طبق غويط",
				type: "bowl",
				diameter_cm: null,
				volume_ml: 660,
				photo_url: "/static/plates/deep_plate.jpg",
			},
			{
				plate_id: "bowl",
				name_en: "Bowl",
				name_ar: "سلطانية",
				type: "bowl",
				diameter_cm: null,
				volume_ml: 510,
				photo_url: "/static/plates/bowl.jpg",
			},
			{
				plate_id: "container",
				name_en: "Takeaway container",
				name_ar: "علبة",
				type: "container",
				diameter_cm: null,
				volume_ml: 890,
				photo_url: "/static/plates/container.jpg",
			},
			{
				plate_id: "none",
				name_en: "No plate",
				name_ar: "من غير طبق",
				type: "none",
				diameter_cm: null,
				volume_ml: null,
				photo_url: "/static/plates/none.jpg",
			},
		];
	}

	const response = await fetchWithTimeout(
		`${baseUrl.replace(/\/$/, "")}/plates`,
		{
			method: "GET",
			headers: { "X-API-Key": apiKey },
		},
		timeoutMs,
	);

	const data = await response.json().catch(() => []);
	if (!response.ok) {
		throw new AppError("Failed to fetch plates catalog.", response.status);
	}
	return data;
};
