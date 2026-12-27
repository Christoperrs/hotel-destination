import type { Config, Context } from "@netlify/functions";
import { db } from "./_lib/db.mts";
import { getAuthUser, requireRoles } from "./_lib/auth.mts";
import { resolveProperty } from "./_lib/tenant.mts";
import { logAudit } from "./_lib/audit.mts";
import { getClientIp, jsonError, jsonResponse, parseJsonBody } from "./_lib/http.mts";
import { createRateRuleSchema } from "./_lib/validation.mts";

function mapRule(row: any) {
  return {
    id: String(row.id),
    propertyId: Number(row.property_id),
    roomId: row.room_id ? String(row.room_id) : null,
    roomName: row.room_name || "All Rooms",
    name: row.name,
    startDate: String(row.start_date).slice(0, 10),
    endDate: String(row.end_date).slice(0, 10),
    multiplier: Number(row.multiplier),
    priority: Number(row.priority),
    active: Boolean(row.active),
    createdAt: row.created_at,
  };
}

export default async (req: Request, context: Context) => {
  if (req.method === "GET") {
    try {
      const authUser = await getAuthUser(req, context);
      const property = await resolveProperty(req, authUser);

      const rows = await db.sql`
        SELECT rr.*, r.name AS room_name
        FROM rate_rules rr
        LEFT JOIN rooms r ON r.id = rr.room_id
        WHERE rr.property_id = ${property.id}
        ORDER BY rr.priority DESC, rr.start_date ASC
      `;

      return jsonResponse(rows.map(mapRule));
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("GET /api/rate-rules error:", err);
      return jsonError("Failed to fetch rate rules", 500);
    }
  }

  try {
    const user = await requireRoles(req, context, ["property_admin", "manager"]);
    const property = await resolveProperty(req, user);
    const ipAddress = getClientIp(req, context);

    if (req.method === "POST") {
      const body = await parseJsonBody(req, createRateRuleSchema);
      const [created] = await db.sql`
        INSERT INTO rate_rules (property_id, room_id, name, start_date, end_date, multiplier, priority, active)
        VALUES (
          ${property.id},
          ${body.roomId || null},
          ${body.name},
          ${body.startDate}::date,
          ${body.endDate}::date,
          ${body.multiplier},
          ${body.priority},
          ${body.active}
        )
        RETURNING *
      `;

      await logAudit({
        propertyId: property.id,
        actor: user,
        action: "rate_rule.created",
        entityType: "rate_rule",
        entityId: created.id,
        ipAddress,
        metadata: { name: body.name, multiplier: body.multiplier },
      });

      return jsonResponse(mapRule(created), 201);
    }

    if (req.method === "PATCH") {
      const raw = await req.json();
      const id = Number(raw.id);
      if (!id) return jsonError("Rule ID is required", 400);

      const [updated] = await db.sql`
        UPDATE rate_rules
        SET active = ${Boolean(raw.active)}
        WHERE id = ${id} AND property_id = ${property.id}
        RETURNING *
      `;
      if (!updated) return jsonError("Rate rule not found", 404);

      await logAudit({
        propertyId: property.id,
        actor: user,
        action: "rate_rule.toggled",
        entityType: "rate_rule",
        entityId: id,
        ipAddress,
        metadata: { active: updated.active },
      });

      return jsonResponse(mapRule(updated));
    }

    if (req.method === "DELETE") {
      const id = Number(new URL(req.url).searchParams.get("id"));
      if (!id) return jsonError("Rule ID is required", 400);

      const [deleted] = await db.sql`
        DELETE FROM rate_rules WHERE id = ${id} AND property_id = ${property.id} RETURNING id
      `;
      if (!deleted) return jsonError("Rate rule not found", 404);

      await logAudit({
        propertyId: property.id,
        actor: user,
        action: "rate_rule.deleted",
        entityType: "rate_rule",
        entityId: id,
        ipAddress,
      });

      return jsonResponse({ deleted: true });
    }

    return jsonError("Method not allowed", 405);
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("/api/rate-rules error:", err);
    return jsonError("Internal server error", 500);
  }
};

export const config: Config = {
  path: "/api/rate-rules",
};
