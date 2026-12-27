import type { Config, Context } from "@netlify/functions";
import { db } from "./_lib/db.mts";
import { getAuthUser } from "./_lib/auth.mts";
import { resolveProperty } from "./_lib/tenant.mts";
import {
  jsonError,
  jsonResponse,
  parseJsonBody,
  publicCachedJson,
  safePurgeTags,
} from "./_lib/http.mts";
import { reviewSchema } from "./_lib/validation.mts";

export default async (req: Request, context: Context) => {
  if (req.method === "GET") {
    try {
      const authUser = await getAuthUser(req, context);
      const property = await resolveProperty(req, authUser);
      const url = new URL(req.url);
      const roomId = url.searchParams.get("roomId");

      const rows = roomId
        ? await db.sql`
            SELECT r.*, rm.name AS room_name
            FROM reviews r
            JOIN rooms rm ON rm.id = r.room_id
            WHERE r.property_id = ${property.id} AND r.room_id = ${Number(roomId)}
            ORDER BY r.created_at DESC
            LIMIT 50
          `
        : await db.sql`
            SELECT r.*, rm.name AS room_name
            FROM reviews r
            JOIN rooms rm ON rm.id = r.room_id
            WHERE r.property_id = ${property.id}
            ORDER BY r.created_at DESC
            LIMIT 20
          `;

      return publicCachedJson(
        rows.map((r: any) => ({
          id: String(r.id),
          roomId: String(r.room_id),
          roomName: r.room_name,
          authorName: r.author_name,
          rating: Number(r.rating),
          comment: r.comment,
          createdAt: r.created_at,
        })),
        {
          tags: [`rooms-${property.id}`, roomId ? `room-${roomId}` : `reviews-${property.id}`],
          varyQuery: ["property", "roomId"],
          ttl: 60,
          swr: 300,
        }
      );
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("GET /api/reviews error:", err);
      return jsonError("Failed to fetch reviews", 500);
    }
  }

  if (req.method === "POST") {
    try {
      const authUser = await getAuthUser(req, context);
      const property = await resolveProperty(req, authUser);
      const body = await parseJsonBody(req, reviewSchema);

      const authorName =
        body.authorName ||
        (authUser ? `${authUser.firstName} ${authUser.lastName}` : "");

      if (!authorName) {
        return jsonError("Author name is required", 400);
      }

      const [room] = await db.sql`
        SELECT id FROM rooms WHERE id = ${body.roomId} AND property_id = ${property.id} LIMIT 1
      `;
      if (!room) return jsonError("Room not found", 404);

      const [created] = await db.sql`
        INSERT INTO reviews (property_id, room_id, user_id, author_name, rating, comment)
        VALUES (${property.id}, ${body.roomId}, ${authUser ? authUser.id : null}, ${authorName}, ${body.rating}, ${body.comment})
        RETURNING *
      `;

      await db.sql`
        UPDATE rooms
        SET
          rating = (SELECT ROUND(AVG(rating)::numeric, 1) FROM reviews WHERE room_id = ${body.roomId}),
          review_count = (SELECT COUNT(*) FROM reviews WHERE room_id = ${body.roomId})
        WHERE id = ${body.roomId}
      `;

      await safePurgeTags([
        `rooms-${property.id}`,
        `room-${body.roomId}`,
        `reviews-${property.id}`,
      ]);

      return jsonResponse(
        {
          id: String(created.id),
          roomId: String(created.room_id),
          authorName: created.author_name,
          rating: Number(created.rating),
          comment: created.comment,
          createdAt: created.created_at,
        },
        201
      );
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("POST /api/reviews error:", err);
      return jsonError("Failed to submit review", 500);
    }
  }

  return jsonError("Method not allowed", 405);
};

export const config: Config = {
  path: "/api/reviews",
  rateLimit: {
    action: "rate_limit",
    aggregateBy: "ip",
    windowSize: 60,
    windowLimit: 10,
  },
};
