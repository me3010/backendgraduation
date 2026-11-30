# NutriWise Backend API

Backend service built with **Node.js**, **Express**, **MongoDB**, and **Redis** for tracking daily progress, meals, and user activity, featuring OpenAPI/Swagger documentation, role-based access control, caching, distributed locks, background queues/workers, and load testing support.

## Tech Stack
- **Runtime & Framework:** Node.js, Express
- **Database & Cache:** MongoDB, Redis
- **Security & Middlewares:** Helmet, CORS, Rate Limit, HPP, Mongo Sanitize, Multer, JWT Authentication & Authorization, Request Validation, Caching & Distributed Locks
- **Background Processing & Testing:** Queues & Workers (`src/queues`, `src/workers`), Load Testing (`load-test.js`)
- **Documentation:** OpenAPI (`openapi.yaml`), Swagger UI (`/api-docs`), JSON Spec (`/openapi.json`)
- **Code Quality & Git Hooks:** Biome (`biome.json`), Husky (`.husky`)
- **Infrastructure & Deployment:** Docker (`Dockerfile.dev`, `Dockerfile.prod`, `docker-compose.dev.yml`, `docker-compose.prod.yml`), Nginx (`nginx`), CI/CD (`.github`), Vercel (`api/index.js`, `vercel.json`)

## Project Structure
- `api/index.js` — Serverless entry point for Vercel
- `server.js` — Local/server entry point
- `vercel.json` — Vercel deployment & routing configuration
- `openapi.yaml` — OpenAPI specification
- `load-test.js` — Load testing script
- `Dockerfile.dev` / `Dockerfile.prod` — Development and production Docker images
- `docker-compose.dev.yml` / `docker-compose.prod.yml` — Development and production Docker Compose setups
- `nginx/` — Reverse proxy configuration
- `.github/` — GitHub workflows / configuration
- `.husky/` — Git hooks configuration
- `biome.json` — Biome linter and formatter configuration
- `src/app.js` — Express app setup, security middlewares, Swagger routes, and `/api/v1` router
- `src/config/` — Application and environment configuration
- `src/controllers/` — Route controllers and business logic
- `src/db/` — Database connection setup
- `src/middlewares/` — Auth, upload, validation, cache, lock, and error handlers
- `src/models/` — Mongoose data models
- `src/queues/` — Job queues setup
- `src/redis/` — Redis client setup
- `src/routes/` — API routes (including `progress.routes.js`)
- `src/services/` — Business/domain services
- `src/validation/` — Request validation schemas
- `src/workers/` — Background workers

 
Running Locally
Bash
npm install
npm run dev
Docker & Nginx
Development: docker compose -f docker-compose.dev.yml up --build

Production: docker compose -f docker-compose.prod.yml up --build

Reverse Proxy: Configured under nginx/

API & Documentation
Production Base URL: https://backendgraduation.vercel.app/api-docs/
Local Base URL: http://localhost:5000/api/v1

Swagger UI: /api-docs

OpenAPI Spec: /openapi.json and /openapi.yaml
