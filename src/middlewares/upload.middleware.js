import { fileTypeFromBuffer } from "file-type";
import multer from "multer";

import { HTTP_STATUS } from "../config/constants.js";
import { AppError } from "./../services/appError.js";

////////////////////////////////////////////////

const storage = multer.memoryStorage();

const fileFilter = (_req, file, cb) => {
	if (file.mimetype?.startsWith("image/")) {
		cb(null, true);
	} else {
		const error = new AppError(
			"Invalid file type! Only image files are allowed.",
			HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE,
		);
		error.code = "UNSUPPORTED_FORMAT";
		error.messageAr = "صيغة الملف غير مدعومة. يرجى رفع صورة صالحة.";
		cb(error, false);
	}
};

const upload = multer({
	storage,
	limits: {
		fileSize: 10 * 1024 * 1024, // 10 MB
		files: 5,
	},
	fileFilter,
});

/////////////////////////////////////////////////////////////////////
export const validateImageBuffer = async (req, _res, next) => {
	if (!req.file && (!req.files || req.files.length === 0)) {
		return next();
	}

	const filesToVerify = [];
	if (req.file) filesToVerify.push(req.file);
	if (req.files) {
		if (Array.isArray(req.files)) {
			filesToVerify.push(...req.files);
		} else {
			Object.values(req.files).forEach((fileGroup) => {
				if (Array.isArray(fileGroup)) filesToVerify.push(...fileGroup);
			});
		}
	}

	const allowedImageMimes = [
		"image/jpeg",
		"image/png",
		"image/webp",
		"image/jpg",
		"image/heic",
		"image/heif",
	];

	for (const file of filesToVerify) {
		if (!file.buffer) {
			const error = new AppError(
				"File buffer is missing or corrupted.",
				HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE,
			);
			error.code = "UNSUPPORTED_FORMAT";
			error.messageAr = "محتوى الملف غير صالح أو تالف.";
			return next(error);
		}

		const detectedType = await fileTypeFromBuffer(file.buffer);

		if (!detectedType || !allowedImageMimes.includes(detectedType.mime)) {
			const error = new AppError(
				`Security Alert: The uploaded file content for "${file.originalname}" does not match a valid image format.`,
				HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE,
			);
			error.code = "UNSUPPORTED_FORMAT";
			error.messageAr = "محتوى الملف لا يطابق صيغة صورة صالحة.";
			return next(error);
		}
	}

	next();
};

export default upload;
