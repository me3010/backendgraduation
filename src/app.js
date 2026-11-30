import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import compression from "compression";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import hpp from "hpp";
import mongoSanitize from "mongo-sanitize";
import swaggerUi from "swagger-ui-express";
import YAML from "yamljs";
import { corsOptions } from "./config/corsOptions.js";
import errorHandler from "./middlewares/errorHandler.js";
import notFoundHandler from "./middlewares/notFoundHandler.js";
import router from "./routes/index.js";

//////////////////////////////////////////////////////

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

const openapiPath = path.resolve(__dirname, "..", "openapi.yaml");
const openapiDocument = fs.existsSync(openapiPath)
	? YAML.load(openapiPath)
	: null;

app.use(compression());
app.use(
	helmet({
		contentSecurityPolicy: true,
		crossOriginEmbedderPolicy: true,
	}),
);
app.use(
	rateLimit({ windowMs: 15 * 60 * 1000, max: 100, standardHeaders: true }),
);
app.use(cors(corsOptions));
app.use(cookieParser());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use((req, _, next) => {
	req.body = mongoSanitize(req.body);
	next();
});

app.use(hpp());
app.set("trust proxy", 1);

if (openapiDocument) {
	app.get("/openapi.yaml", (_req, res) => {
		res.type("text/yaml").sendFile(openapiPath);
	});

	app.use(
		"/api-docs",
		helmet({
			contentSecurityPolicy: false,
			crossOriginEmbedderPolicy: false,
		}),
		swaggerUi.serve,
		swaggerUi.setup(openapiDocument, {
			customCssUrl:
				"https://unpkg.com/swagger-ui-dist@5.17.14/swagger-ui.css",
			customJs: [
				"https://unpkg.com/swagger-ui-dist@5.17.14/swagger-ui-bundle.js",
				"https://unpkg.com/swagger-ui-dist@5.17.14/swagger-ui-standalone-preset.js",
			],
		}),
	);
}

app.use("/api/v1", router);
app.use(notFoundHandler);
app.use(errorHandler);

//////////////////////////////////////////////////////

export default app;