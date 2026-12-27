import type { Config, Context } from "@netlify/functions";
import { db } from "./_lib/db.mts";
import { getAuthUser, requireRoles } from "./_lib/auth.mts";
import { resolveProperty } from "./_lib/tenant.mts";
import { logAudit } from "./_lib/audit.mts";
import {
  getClientIp,
  jsonError,
  jsonResponse,
  parseJsonBody,
  publicCachedJson,
  safePurgeTags,
} from "./_lib/http.mts";
import { createPromoSchema, isStaffRole } from "./_lib/validation.mts";

function mapPromo(row: any) {
  return {
    id: String(row.id),
    propertyId: Number(row.property_id),
    code: row.code,
    title: row.title,
    description: row.description,
    discountType: row.discount_type,
    discountValue: Number(row.discount_value),
    minNights: Number(row.min_nights),
    maxUses: row.max_uses != null ? Number(row.max_uses) : null,
    timesUsed: Number(row.times_used || 0),
    validFrom: String(row.valid_from).slice(0, 10),
    validUntil: String(row.valid_until).slice(0, 10),
    active: Boolean(row.active),
  };
}

export default async (req: Request, context: Context) => {
  if (req.method === "GET") {
    try {
      const authUser = await getAuthUser(req, context);
      const property = await resolveProperty(req, authUser);
      const url = new URL(req.url);
      const code = url.searchParams.get("code")?.trim().toUpperCase();
      const nights = Number(url.searchParams.get("nights") || 1);
      const all = url.searchParams.get("all") === "true";

      if (all) {
        if (!authUser || !isStaffRole(authUser.role)) {
          return jsonError("Forbidden: Staff access required", 403);
        }
        const rows = await db.sql`
          SELECT * FROM promo_codes WHERE property_id = ${property.id} ORDER BY id DESC
        `;
        return jsonResponse(rows.map(mapPromo));
      }

      if (code) {
        const [promo] = await db.sql`
          SELECT * FROM promo_codes
          WHERE property_id = ${property.id}
            AND UPPER(code) = ${code}
            AND active = TRUE
            AND valid_from <= CURRENT_DATE
            AND valid_until >= CURRENT_DATE
          LIMIT 1
        `;
        if (!promo) {
          return jsonError("Invalid or expired promo code", 404);
        }
        if (promo.max_uses != null && Number(promo.times_used) >= Number(promo.max_uses)) {
          return jsonError("This promo code has reached its usage limit", 400);
        }
        if (nights < Number(promo.min_nights)) {
          return jsonError(
            `This promo requires a minimum stay of ${promo.min_nights} night(s)`,
            400
          );
        }
        return jsonResponse(mapPromo(promo));
      }

      const rows = await db.sql`
        SELECT * FROM promo_codes
        WHERE property_id = ${property.id}
          AND active = TRUE
          AND valid_until >= CURRENT_DATE
        ORDER BY id ASC
      `;

      return publicCachedJson(rows.map(mapPromo), {
        tags: [`promos-${property.id}`],
        varyQuery: ["property"],
        ttl: 60,
        swr: 300,
      });
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("GET /api/promos error:", err);
      return jsonError("Failed to fetch promos", 500);
    }
  }

  try {
    const user = await requireRoles(req, context, ["property_admin", "manager"]);
    const property = await resolveProperty(req, user);
    const ipAddress = getClientIp(req, context);

    if (req.method === "POST") {
      const body = await parseJsonBody(req, createPromoSchema);
      const code = body.code.toUpperCase();

      const [created] = await db.sql`
        INSERT INTO promo_codes (
          property_id, code, title, description, discount_type, discount_value,
          min_nights, max_uses, valid_from, valid_until, active
        ) VALUES (
          ${property.id},
          ${code},
          ${body.title},
          ${body.description},
          ${body.discountType},
          ${body.discountValue},
          ${body.minNights},
          ${body.maxUses ?? null},
          COALESCE(${body.validFrom ?? null}::date, CURRENT_DATE),
          COALESCE(${body.validUntil ?? null}::date, CURRENT_DATE + INTERVAL '1 year'),
          TRUE
        )
        RETURNING *
      `;

      await logAudit({
        propertyId: property.id,
        actor: user,
        action: "promo.created",
        entityType: "promo_code",
        entityId: created.id,
        ipAddress,
        metadata: { code },
      });

      await safePurgeTags([`promos-${property.id}`]);
      return jsonResponse(mapPromo(created), 201);
    }

    if (req.method === "PATCH") {
      const body = await req.json();
      const id = Number(body.id);
      if (!id) return jsonError("Promo ID is required", 400);

      const [updated] = await db.sql`
        UPDATE promo_codes
        SET active = ${Boolean(body.active)}
        WHERE id = ${id} AND property_id = ${property.id}
        RETURNING *
      `;
      if (!updated) return jsonError("Promo not found", 404);

      await logAudit({
        propertyId: property.id,
        actor: user,
        action: "promo.toggled",
        entityType: "promo_code",
        entityId: id,
        ipAddress,
        metadata: { active: updated.active },
      });

      await safePurgeTags([`promos-${property.id}`]);
      return jsonResponse(mapPromo(updated));
    }

    if (req.method === "DELETE") {
      const id = Number(new URL(req.url).searchParams.get("id"));
      if (!id) return jsonError("Promo ID is required", 400);

      await db.sql`
        DELETE FROM promo_codes WHERE id = ${id} AND property_id = ${property.id}
      `;

      await logAudit({
        propertyId: property.id,
        actor: user,
        action: "promo.deleted",
        entityType: "promo_code",
        entityId: id,
        ipAddress,
      });

      await safePurgeTags([`promos-${property.id}`]);
      return jsonResponse({ deleted: true });
    }

    return jsonError("Method not allowed", 405);
  } catch (err: any) {
    if (err instanceof Response) return err;
    if (err?.code === "23505") {
      return jsonError("Promo code already exists for this property", 409);
    }
    console.error("/api/promos error:", err);
    return jsonError("Internal server error", 500);
  }
};

export const config: Config = {
  path: "/api/promos",
};
