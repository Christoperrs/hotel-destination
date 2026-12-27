import type { Config } from "@netlify/functions";
import { db } from "./_lib/db.mts";
import { jsonError, jsonResponse } from "./_lib/http.mts";

export default async (req: Request) => {
  if (req.method !== "GET") {
    return jsonError("Method not allowed", 405);
  }

  const start = Date.now();
  try {
    await db.sql`SELECT 1 AS ok`;
    return jsonResponse({
      status: "ok",
      dbLatencyMs: Date.now() - start,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error("Healthcheck error:", err);
    return jsonError("Database connectivity check failed", 503);
  }
};

export const config: Config = {
  path: "/api/health",
};
