import type { Config } from "@netlify/functions";
import { getDatabase } from "@netlify/database";
import { requireAdmin, jsonError } from "./_lib/auth.mts";

const db = getDatabase();

function mapPromo(row: any) {
  return {
    id: String(row.id),
    code: row.code,
    title: row.title,
    description: row.description,
    discountType: row.discount_type,
    discountValue: Number(row.discount_value),
    minNights: Number(row.min_nights),
    validFrom: row.valid_from,
    validUntil: row.valid_until,
    active: Boolean(row.active),
  };
}

export default async (req: Request) => {
  if (req.method === "GET") {
    try {
      const url = new URL(req.url);
      const code = url.searchParams.get("code")?.trim().toUpperCase();
      const nights = Number(url.searchParams.get("nights") || 1);
      const all = url.searchParams.get("all") === "true";

      if (code) {
        const [promo] = await db.sql`
          SELECT * FROM promo_codes
          WHERE UPPER(code) = ${code}
            AND active = TRUE
            AND valid_from <= CURRENT_DATE
            AND valid_until >= CURRENT_DATE
          LIMIT 1
        `;
        if (!promo) {
          return jsonError("Invalid or expired promo code", 404);
        }
        if (nights < Number(promo.min_nights)) {
          return jsonError(
            `This promo requires a minimum stay of ${promo.min_nights} night(s)`,
            400
          );
        }
        return Response.json(mapPromo(promo));
      }

      const rows = all
        ? await db.sql`SELECT * FROM promo_codes ORDER BY id DESC`
        : await db.sql`
            SELECT * FROM promo_codes
            WHERE active = TRUE AND valid_until >= CURRENT_DATE
            ORDER BY id ASC
          `;

      return Response.json(rows.map(mapPromo));
    } catch (err) {
      console.error("GET /api/promos error:", err);
      return jsonError("Failed to fetch promos", 500);
    }
  }

  try {
    requireAdmin(req);

    if (req.method === "POST") {
      const body = await req.json();
      const code = String(body.code || "").trim().toUpperCase();
      const title = String(body.title || "").trim();
      const description = String(body.description || "").trim();
      const discountType = body.discountType === "fixed" ? "fixed" : "percent";
      const discountValue = Number(body.discountValue || 0);
      const minNights = Number(body.minNights || 1);

      if (!code || !title || discountValue <= 0) {
        return jsonError("Code, title, and valid discount value are required", 400);
      }

      const [created] = await db.sql`
        INSERT INTO promo_codes (code, title, description, discount_type, discount_value, min_nights, active)
        VALUES (${code}, ${title}, ${description}, ${discountType}, ${discountValue}, ${minNights}, true)
        RETURNING *
      `;
      return Response.json(mapPromo(created), { status: 201 });
    }

    if (req.method === "PATCH") {
      const body = await req.json();
      const id = Number(body.id);
      if (!id) return jsonError("Promo ID is required", 400);

      const [updated] = await db.sql`
        UPDATE promo_codes
        SET active = ${Boolean(body.active)}
        WHERE id = ${id}
        RETURNING *
      `;
      if (!updated) return jsonError("Promo not found", 404);
      return Response.json(mapPromo(updated));
    }

    if (req.method === "DELETE") {
      const url = new URL(req.url);
      const id = Number(url.searchParams.get("id"));
      if (!id) return jsonError("Promo ID is required", 400);

      await db.sql`DELETE FROM promo_codes WHERE id = ${id}`;
      return Response.json({ deleted: true });
    }

    return jsonError("Method not allowed", 405);
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("/api/promos error:", err);
    return jsonError("Internal server error", 500);
  }
};

export const config: Config = {
  path: "/api/promos",
};
