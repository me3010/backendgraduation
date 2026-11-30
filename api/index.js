
import app from "../src/app.js";
import { connectDatabase } from "../src/db/db.js";
import { connectRedis } from "../src/redis/redisClient.js";

let connected = false;

async function initConnections() {
  if (connected) return;
  try {
    await Promise.allSettled([connectDatabase(), connectRedis()]);
    connected = true;
  } catch {
   }
}

export default async function handler(req, res) {
  await initConnections();
  return app(req, res);
}