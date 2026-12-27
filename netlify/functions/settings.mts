import type { Config } from "@netlify/functions";
import { getDatabase } from "@netlify/database";
import { requireAdmin, jsonError } from "./_lib/auth.mts";

const db = getDatabase();

export default async (req: Request) => {
  if (req.method === "GET") {
    try {
      const rows = await db.sql`SELECT key, value FROM hotel_settings`;
      const settings: Record<string, any> = {};
      for (const row of rows) {
        settings[row.key] = row.value;
      }
      return Response.json(settings);
    } catch (err) {
      console.error("GET /api/settings error:", err);
      return jsonError("Failed to load settings", 500);
    }
  }

  if (req.method === "PUT") {
    try {
      requireAdmin(req);
      const body = await req.json();

      for (const [key, value] of Object.entries(body)) {
        await db.sql`
          INSERT INTO hotel_settings (key, value, updated_at)
          VALUES (${key}, ${JSON.stringify(value)}::jsonb, NOW())
          ON CONFLICT (key)
          DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
        `;
      }

      return Response.json({ saved: true });
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("PUT /api/settings error:", err);
      return jsonError("Failed to save settings", 500);
    }
  }

  return jsonError("Method not allowed", 405);
};

export const config: Config = {
  path: "/api/settings",
};
