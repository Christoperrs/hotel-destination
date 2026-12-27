import type { Config, Context } from "@netlify/functions";
import { db } from "./_lib/db.mts";
import { requireRoles } from "./_lib/auth.mts";
import { resolveProperty } from "./_lib/tenant.mts";
import { logAudit } from "./_lib/audit.mts";
import {
  getClientIp,
  jsonError,
  jsonResponse,
  parseJsonBody,
  parsePagination,
} from "./_lib/http.mts";
import { updateGuestProfileSchema } from "./_lib/validation.mts";

function mapGuest(g: any) {
  return {
    id: String(g.id),
    propertyId: Number(g.property_id),
    userId: g.user_id ? String(g.user_id) : null,
    fullName: g.full_name,
    email: g.email,
    phone: g.phone || "",
    idDocumentNumber: g.id_document_number || "",
    nationality: g.nationality || "",
    vipTier: g.vip_tier,
    loyaltyPoints: Number(g.loyalty_points || 0),
    totalStays: Number(g.total_stays || 0),
    totalSpent: Number(g.total_spent || 0),
    preferences: g.preferences || "",
    isBlacklisted: Boolean(g.is_blacklisted),
    createdAt: g.created_at,
  };
}

export default async (req: Request, context: Context) => {
  try {
    const user = await requireRoles(req, context, [
      "property_admin",
      "manager",
      "receptionist",
      "accountant",
    ]);
    const property = await resolveProperty(req, user);

    if (req.method === "GET") {
      const url = new URL(req.url);
      const { page, limit, offset } = parsePagination(url, 25, 100);
      const search = (url.searchParams.get("search") || "").trim().toLowerCase();
      const vipTier = url.searchParams.get("vipTier") || "";

      const params: unknown[] = [property.id];
      const conditions: string[] = [`property_id = $1`];

      if (vipTier && vipTier !== "all") {
        params.push(vipTier);
        conditions.push(`vip_tier = $${params.length}`);
      }
      if (search) {
        params.push(`%${search}%`);
        conditions.push(
          `(LOWER(full_name) LIKE $${params.length} OR LOWER(email) LIKE $${params.length} OR LOWER(COALESCE(phone, '')) LIKE $${params.length})`
        );
      }

      const where = conditions.join(" AND ");
      const client = await db.pool.connect();
      try {
        const countRes = await (client as any).query(
          `SELECT COUNT(*)::int AS total FROM guest_profiles WHERE ${where}`,
          params
        );
        const total = Number(countRes.rows[0]?.total || 0);

        const dataParams = [...params, limit, offset];
        const rowsRes = await (client as any).query(
          `SELECT * FROM guest_profiles
           WHERE ${where}
           ORDER BY total_spent DESC, updated_at DESC
           LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
          dataParams
        );

        return jsonResponse({
          items: rowsRes.rows.map(mapGuest),
          total,
          page,
          limit,
        });
      } finally {
        client.release();
      }
    }

    if (req.method === "PATCH") {
      const body = await parseJsonBody(req, updateGuestProfileSchema);
      const [existing] = await db.sql`
        SELECT * FROM guest_profiles WHERE id = ${body.id} AND property_id = ${property.id} LIMIT 1
      `;
      if (!existing) return jsonError("Guest profile not found", 404);

      const [updated] = await db.sql`
        UPDATE guest_profiles
        SET
          full_name = ${body.fullName ?? existing.full_name},
          phone = ${body.phone !== undefined ? body.phone : existing.phone},
          id_document_number = ${
            body.idDocumentNumber !== undefined ? body.idDocumentNumber : existing.id_document_number
          },
          nationality = ${body.nationality !== undefined ? body.nationality : existing.nationality},
          vip_tier = ${body.vipTier ?? existing.vip_tier},
          loyalty_points = ${
            body.loyaltyPoints != null ? body.loyaltyPoints : Number(existing.loyalty_points)
          },
          preferences = ${body.preferences !== undefined ? body.preferences : existing.preferences},
          is_blacklisted = ${
            body.isBlacklisted !== undefined ? body.isBlacklisted : existing.is_blacklisted
          },
          updated_at = NOW()
        WHERE id = ${body.id} AND property_id = ${property.id}
        RETURNING *
      `;

      await logAudit({
        propertyId: property.id,
        actor: user,
        action: "guest_profile.updated",
        entityType: "guest_profile",
        entityId: body.id,
        ipAddress: getClientIp(req, context),
        metadata: {
          vipTier: updated.vip_tier,
          isBlacklisted: updated.is_blacklisted,
        },
      });

      return jsonResponse(mapGuest(updated));
    }

    return jsonError("Method not allowed", 405);
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("/api/guests error:", err);
    return jsonError("Internal server error", 500);
  }
};

export const config: Config = {
  path: "/api/guests",
};
