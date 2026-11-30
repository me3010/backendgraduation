import { v2 as cloudinary } from "cloudinary";
import { HTTP_STATUS } from "../config/constants.js";
import environment from "../config/environment.js";
import logger from "./logger.js";
import { AppError } from "./appError.js";

cloudinary.config({
	cloud_name: environment.cloudinary.cloudinaryCloudName,
	api_key: environment.cloudinary.cloudinaryApiKey,
	api_secret: environment.cloudinary.cloudinaryApiSecret,
	secure: true,
});

export const uploadImages = async (
	fileBuffers,
	folderName = "my_app_uploads",
) => {
	if (!fileBuffers || !Array.isArray(fileBuffers) || fileBuffers.length === 0)
		return null;

	const uploadPromises = fileBuffers.map((buffer) => {
		return new Promise((resolve, reject) => {
			const stream = cloudinary.uploader.upload_stream(
				{
					folder: folderName,
					resource_type: "image",
					fetch_format: "auto",
					quality: "auto",
				},
				(error, result) => {
					if (error) return reject(error);
					resolve({
						url: result.secure_url,
						publicId: result.public_id,
					});
				},
			);
			stream.end(buffer);
		});
	});

	try {
		const results = await Promise.all(uploadPromises);
		logger.info({
			message: "Images uploaded successfully to Cloudinary",
			count: results.length,
		});
		return results;
	} catch (error) {
		logger.error({ message: "Cloudinary Upload Error", error: error.message });
		throw new AppError(
			"Failed to upload images to Cloudinary",
			HTTP_STATUS.INTERNAL_ERROR,
			{
				cause: error,
			},
		);
	}
};

export const deleteImages = async (publicIds) => {
	if (!publicIds || !Array.isArray(publicIds) || publicIds.length === 0)
		return null;

	try {
		const result = await cloudinary.api.delete_resources(publicIds);
		logger.info({ message: "Images deleted from Cloudinary", publicIds });
		return result;
	} catch (error) {
		logger.error({
			message: "Cloudinary Deletion Error",
			error: error.message,
		});
		throw new AppError(
			"Failed to delete images from Cloudinary",
			HTTP_STATUS.INTERNAL_ERROR,
			{
				cause: error,
			},
		);
	}
};

export const getPublicId = (url) => {
	if (!url || !typeof url === "string" || !url.includes("cloudinary.com"))
		return null;
	try {
		const parts = url.split("/upload/");
		if (parts.length < 2) return null;

		const pathSegments = parts[1].split("/");
		const cleanSegments = pathSegments[0].startsWith("v")
			? pathSegments.slice(1)
			: pathSegments;

		const file = cleanSegments.join("/");
		return file.substring(0, file.lastIndexOf("."));
	} catch {
		return null;
	}
};
