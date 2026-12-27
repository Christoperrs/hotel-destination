import type { Config, Context } from "@netlify/functions";
import { db } from "./_lib/db.mts";
import { getAuthUser, requireRoles } from "./_lib/auth.mts";
import { resolveProperty } from "./_lib/tenant.mts";
import { logAudit } from "./_lib/audit.mts";
import {
  getClientIp,
  jsonError,
  jsonResponse,
  publicCachedJson,
  safePurgeTags,
} from "./_lib/http.mts";

export default async (req: Request, context: Context) => {
  if (req.method === "GET") {
    try {
      const authUser = await getAuthUser(req, context);
      const property = await resolveProperty(req, authUser);

      const rows = await db.sql`
        SELECT key, value FROM property_settings WHERE property_id = ${property.id}
      `;
      const settings: Record<string, any> = {};
      for (const row of rows) {
        settings[row.key] = row.value;
      }

      if (!settings.general) {
        settings.general = {
          hotelName: property.name,
          email: property.contactEmail,
          phone: property.contactPhone,
          address: property.address,
          timezone: property.timezone,
          currency: property.currency,
        };
      }

      return publicCachedJson(settings, {
        tags: [`settings-${property.id}`, `tenant-${property.slug}`],
        varyQuery: ["property"],
        ttl: 60,
        swr: 300,
      });
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("GET /api/settings error:", err);
      return jsonError("Failed to load settings", 500);
    }
  }

  if (req.method === "PUT") {
    try {
      const user = await requireRoles(req, context, ["property_admin", "manager"]);
      const property = await resolveProperty(req, user);
      const body = await req.json();

      if (!body || typeof body !== "object") {
        return jsonError("Invalid settings payload", 400);
      }

      for (const [key, value] of Object.entries(body)) {
        if (!["general", "booking", "notifications"].includes(key)) continue;
        await db.sql`
          INSERT INTO property_settings (property_id, key, value, updated_at)
          VALUES (${property.id}, ${key}, ${JSON.stringify(value)}::jsonb, NOW())
          ON CONFLICT (property_id, key)
          DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
        `;
      }

      if (body.general && typeof body.general === "object") {
        const g = body.general as Record<string, any>;
        await db.sql`
          UPDATE properties
          SET
            name = COALESCE(${g.hotelName ?? null}, name),
            contact_email = COALESCE(${g.email ?? null}, contact_email),
            contact_phone = COALESCE(${g.phone ?? null}, contact_phone),
            address = COALESCE(${g.address ?? null}, address),
            timezone = COALESCE(${g.timezone ?? null}, timezone),
            currency = COALESCE(${g.currency ?? null}, currency)
          WHERE id = ${property.id}
        `;
      }

      await logAudit({
        propertyId: property.id,
        actor: user,
        action: "settings.updated",
        entityType: "property_settings",
        entityId: property.id,
        ipAddress: getClientIp(req, context),
        metadata: { keys: Object.keys(body) },
      });

      await safePurgeTags([`settings-${property.id}`, `tenant-${property.slug}`]);
      return jsonResponse({ saved: true });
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
