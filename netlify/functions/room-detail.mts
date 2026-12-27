import type { Config, Context } from "@netlify/functions";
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

export default async (req: Request, context: Context) => {
  const id = Number(context.params.id);
  if (!id || Number.isNaN(id)) {
    return jsonError("Invalid room ID", 400);
  }

  if (req.method === "GET") {
    try {
      const [room] = await db.sql`SELECT * FROM rooms WHERE id = ${id} LIMIT 1`;
      if (!room) {
        return jsonError("Room not found", 404);
      }

      const reviews = await db.sql`
        SELECT id, author_name, rating, comment, created_at
        FROM reviews
        WHERE room_id = ${id}
        ORDER BY created_at DESC
      `;

      return Response.json({
        ...mapRoom(room),
        reviews: reviews.map((r: any) => ({
          id: String(r.id),
          authorName: r.author_name,
          rating: Number(r.rating),
          comment: r.comment,
          createdAt: r.created_at,
        })),
      });
    } catch (err) {
      console.error("GET /api/rooms/:id error:", err);
      return jsonError("Failed to fetch room", 500);
    }
  }

  if (req.method === "PATCH") {
    try {
      requireAdmin(req);
      const body = await req.json();

      const [existing] = await db.sql`SELECT * FROM rooms WHERE id = ${id} LIMIT 1`;
      if (!existing) {
        return jsonError("Room not found", 404);
      }

      const images =
        body.images !== undefined
          ? JSON.stringify(body.images)
          : JSON.stringify(existing.images);
      const amenities =
        body.amenities !== undefined
          ? JSON.stringify(body.amenities)
          : JSON.stringify(existing.amenities);

      const [updated] = await db.sql`
        UPDATE rooms
        SET
          name = ${body.name ?? existing.name},
          type = ${body.type ?? existing.type},
          description = ${body.description ?? existing.description},
          short_description = ${body.shortDescription ?? existing.short_description},
          price = ${body.price != null ? Number(body.price) : Number(existing.price)},
          capacity = ${body.capacity != null ? Number(body.capacity) : Number(existing.capacity)},
          size = ${body.size != null ? Number(body.size) : Number(existing.size)},
          beds = ${body.beds ?? existing.beds},
          images = ${images}::jsonb,
          amenities = ${amenities}::jsonb,
          featured = ${body.featured !== undefined ? Boolean(body.featured) : existing.featured},
          available = ${body.available !== undefined ? Boolean(body.available) : existing.available},
          weekend_price_multiplier = ${
            body.weekendPriceMultiplier != null
              ? Number(body.weekendPriceMultiplier)
              : Number(existing.weekend_price_multiplier)
          },
          holiday_price_multiplier = ${
            body.holidayPriceMultiplier != null
              ? Number(body.holidayPriceMultiplier)
              : Number(existing.holiday_price_multiplier)
          }
        WHERE id = ${id}
        RETURNING *
      `;

      return Response.json(mapRoom(updated));
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("PATCH /api/rooms/:id error:", err);
      return jsonError("Failed to update room", 500);
    }
  }

  if (req.method === "DELETE") {
    try {
      requireAdmin(req);
      const [deleted] = await db.sql`
        DELETE FROM rooms WHERE id = ${id} RETURNING id
      `;
      if (!deleted) {
        return jsonError("Room not found", 404);
      }
      return Response.json({ deleted: true, id: String(id) });
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("DELETE /api/rooms/:id error:", err);
      return jsonError("Cannot delete room with existing bookings", 409);
    }
  }

  return jsonError("Method not allowed", 405);
};

export const config: Config = {
  path: "/api/rooms/:id",
};
