import type { Config } from "@netlify/functions";
import { getDatabase } from "@netlify/database";
import { requireAdmin, jsonError } from "./_lib/auth.mts";

const db = getDatabase();

function mapRoom(row: any) {
  return {
    id: String(row.id),
    name: row.name,
    type: row.type,
    description: row.description,
    shortDescription: row.short_description,
    price: Number(row.price),
    capacity: Number(row.capacity),
    size: Number(row.size),
    beds: row.beds,
    images: row.images || [],
    amenities: row.amenities || [],
    featured: Boolean(row.featured),
    rating: Number(row.rating),
    reviewCount: Number(row.review_count),
    available: Boolean(row.available),
    weekendPriceMultiplier: Number(row.weekend_price_multiplier),
    holidayPriceMultiplier: Number(row.holiday_price_multiplier),
  };
}

export default async (req: Request) => {
  if (req.method === "GET") {
    try {
      const url = new URL(req.url);
      const type = url.searchParams.get("type");
      const featured = url.searchParams.get("featured");
      const checkIn = url.searchParams.get("checkIn");
      const checkOut = url.searchParams.get("checkOut");
      const guests = Number(url.searchParams.get("guests") || 0);

      let rows = await db.sql`SELECT * FROM rooms ORDER BY id ASC`;

      if (type && type !== "all") {
        rows = rows.filter((r: any) => r.type === type);
      }
      if (featured === "true") {
        rows = rows.filter((r: any) => r.featured);
      }
      if (guests > 0) {
        rows = rows.filter((r: any) => Number(r.capacity) >= guests);
      }

      if (checkIn && checkOut) {
        const overlapping = await db.sql<{ room_id: number }>`
          SELECT DISTINCT room_id
          FROM bookings
          WHERE status != 'cancelled'
            AND check_in < ${checkOut}::date
            AND check_out > ${checkIn}::date
        `;
        const bookedIds = new Set(overlapping.map((b) => Number(b.room_id)));
        rows = rows.map((r: any) => ({
          ...r,
          available: Boolean(r.available) && !bookedIds.has(Number(r.id)),
        }));
      }

      return Response.json(rows.map(mapRoom));
    } catch (err) {
      console.error("GET /api/rooms error:", err);
      return jsonError("Failed to fetch rooms", 500);
    }
  }

  if (req.method === "POST") {
    try {
      requireAdmin(req);
      const body = await req.json();

      if (!body.name || !body.type || body.price == null || body.capacity == null) {
        return jsonError("Missing required room fields", 400);
      }

      const images = JSON.stringify(Array.isArray(body.images) ? body.images : []);
      const amenities = JSON.stringify(Array.isArray(body.amenities) ? body.amenities : []);

      const [created] = await db.sql`
        INSERT INTO rooms (
          name, type, description, short_description, price, capacity, size,
          beds, images, amenities, featured, available,
          weekend_price_multiplier, holiday_price_multiplier
        )
        VALUES (
          ${body.name},
          ${body.type},
          ${body.description || ""},
          ${body.shortDescription || ""},
          ${Number(body.price)},
          ${Number(body.capacity)},
          ${Number(body.size || 35)},
          ${body.beds || "N/A"},
          ${images}::jsonb,
          ${amenities}::jsonb,
          ${Boolean(body.featured)},
          ${body.available !== false},
          ${Number(body.weekendPriceMultiplier || 1.2)},
          ${Number(body.holidayPriceMultiplier || 1.5)}
        )
        RETURNING *
      `;

      return Response.json(mapRoom(created), { status: 201 });
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("POST /api/rooms error:", err);
      return jsonError("Failed to create room", 500);
    }
  }

  return jsonError("Method not allowed", 405);
};

export const config: Config = {
  path: "/api/rooms",
};
