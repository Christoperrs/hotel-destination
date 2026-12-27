import type { Config, Context } from "@netlify/functions";
import { db } from "./_lib/db.mts";
import { requireRoles } from "./_lib/auth.mts";
import { resolveProperty } from "./_lib/tenant.mts";
import { jsonError, jsonResponse, parsePagination } from "./_lib/http.mts";

export default async (req: Request, context: Context) => {
  if (req.method !== "GET") {
    return jsonError("Method not allowed", 405);
  }

  try {
    const user = await requireRoles(req, context, [
      "property_admin",
      "manager",
      "accountant",
    ]);
    const property = await resolveProperty(req, user);
    const url = new URL(req.url);
    const { page, limit, offset } = parsePagination(url, 30, 100);
    const action = (url.searchParams.get("action") || "").trim();

    const params: unknown[] = [property.id];
    const conditions: string[] = [`property_id = $1`];

    if (action) {
      params.push(`%${action.toLowerCase()}%`);
      conditions.push(`LOWER(action) LIKE $${params.length}`);
    }

    const where = conditions.join(" AND ");
    const client = await db.pool.connect();
    try {
      const countRes = await (client as any).query(
        `SELECT COUNT(*)::int AS total FROM audit_logs WHERE ${where}`,
        params
      );
      const total = Number(countRes.rows[0]?.total || 0);

      const dataParams = [...params, limit, offset];
      const rowsRes = await (client as any).query(
        `SELECT * FROM audit_logs
         WHERE ${where}
         ORDER BY created_at DESC
         LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
        dataParams
      );

      return jsonResponse({
        items: rowsRes.rows.map((r: any) => ({
          id: String(r.id),
          propertyId: Number(r.property_id),
          actorEmail: r.actor_email || "system",
          actorRole: r.actor_role || "system",
          action: r.action,
          entityType: r.entity_type,
          entityId: r.entity_id || "",
          ipAddress: r.ip_address || "",
          metadata: r.metadata || {},
          createdAt: r.created_at,
        })),
        total,
        page,
        limit,
      });
    } finally {
      client.release();
    }
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("GET /api/audit-logs error:", err);
    return jsonError("Failed to fetch audit logs", 500);
  }
};

export const config: Config = {
  path: "/api/audit-logs",
};
