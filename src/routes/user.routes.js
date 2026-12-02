import express from "express";

import {
	createUser,
	deleteAllUsers,
	deleteUser,
	getprofile,
	getUserById,
	getUsers,
	updateUser,
} from "../controllers/user.controller.js";
import {
	authenticate,
	authorize,
} from "../middlewares/authentecation.middleware.js";
import { cache } from "../middlewares/cache.middleware.js";
import { clearCache } from "../middlewares/clearCache.js";
import { withLock } from "../middlewares/lock.middleware.js";
import upload, {
	validateImageBuffer,
} from "../middlewares/upload.middleware.js";
import validate from "../middlewares/validation.middleware.js";
import {
	createUserSchema,
	updateUserSchema,
} from "../validation/auth.schema.js";
import objectIdSchema from "../validation/id.schema.js";

const router = express.Router();
router.use(authenticate);

// http://localhost:3000/api/v1/users/all
router.get("/all", authorize("admin"), cache(300), getUsers);

// http://localhost:3000/api/v1/users/profile
router.get("/profile", getprofile);

// http://localhost:3000/api/v1/users/add
router.post(
	"/add",
	authorize("admin"),
	upload.single("avatar"),
	validateImageBuffer,
	validate(createUserSchema),
	withLock((req) => `lock:user:create:${req.body?.email || "new"}`),
	clearCache("/api/v1/users/all"),
	createUser,
);

router.delete("/delete-all", authorize("admin"), deleteAllUsers);
// http://localhost:3000/api/v1/users/6aa73645fc10839d57d4b55a
router.get(
	"/:id",
	authorize("admin"),
	validate(objectIdSchema, "params"),
	cache(300),
	getUserById,
);

router.patch(
	"/:id",
	validate(objectIdSchema, "params"),
	upload.single("avatar"),
	validateImageBuffer,
	validate(updateUserSchema),
	withLock((req) => `lock:user:update:${req.params.id}`),
	clearCache("/api/v1/users/all"),
	updateUser,
);

router.delete(
	"/:id",
	authorize("admin"),
	validate(objectIdSchema, "params"),
	clearCache("/api/v1/users/all"),
	deleteUser,
);

export default router;
