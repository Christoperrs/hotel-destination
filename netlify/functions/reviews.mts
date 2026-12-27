import type { Config } from "@netlify/functions";
import { getDatabase } from "@netlify/database";
import { getAuthUser, jsonError } from "./_lib/auth.mts";

const db = getDatabase();

export default async (req: Request) => {
  if (req.method === "GET") {
    try {
      const url = new URL(req.url);
      const roomId = url.searchParams.get("roomId");
      const rows = roomId
        ? await db.sql`
            SELECT r.*, rm.name AS room_name
            FROM reviews r
            JOIN rooms rm ON rm.id = r.room_id
            WHERE r.room_id = ${Number(roomId)}
            ORDER BY r.created_at DESC
          `
        : await db.sql`
            SELECT r.*, rm.name AS room_name
            FROM reviews r
            JOIN rooms rm ON rm.id = r.room_id
            ORDER BY r.created_at DESC
            LIMIT 20
          `;

      return Response.json(
        rows.map((r: any) => ({
          id: String(r.id),
          roomId: String(r.room_id),
          roomName: r.room_name,
          authorName: r.author_name,
          rating: Number(r.rating),
          comment: r.comment,
          createdAt: r.created_at,
        }))
      );
    } catch (err) {
      console.error("GET /api/reviews error:", err);
      return jsonError("Failed to fetch reviews", 500);
    }
  }

  if (req.method === "POST") {
    try {
      const authUser = getAuthUser(req);
      const body = await req.json();
      const roomId = Number(body.roomId);
      const rating = Number(body.rating);
      const comment = String(body.comment || "").trim();
      const authorName =
        String(body.authorName || "").trim() ||
        (authUser ? `${authUser.firstName} ${authUser.lastName}` : "");

      if (!roomId || !authorName || !comment || rating < 1 || rating > 5) {
        return jsonError("Valid roomId, authorName, rating (1-5), and comment are required", 400);
      }

      const [created] = await db.sql`
        INSERT INTO reviews (room_id, user_id, author_name, rating, comment)
        VALUES (${roomId}, ${authUser ? authUser.id : null}, ${authorName}, ${rating}, ${comment})
        RETURNING *
      `;

      // Recalculate room rating and review_count
      await db.sql`
        UPDATE rooms
        SET
          rating = (SELECT ROUND(AVG(rating)::numeric, 1) FROM reviews WHERE room_id = ${roomId}),
          review_count = (SELECT COUNT(*) FROM reviews WHERE room_id = ${roomId})
        WHERE id = ${roomId}
      `;

      return Response.json(
        {
          id: String(created.id),
          roomId: String(created.room_id),
          authorName: created.author_name,
          rating: Number(created.rating),
          comment: created.comment,
          createdAt: created.created_at,
        },
        { status: 201 }
      );
    } catch (err) {
      console.error("POST /api/reviews error:", err);
      return jsonError("Failed to submit review", 500);
    }
  }

  return jsonError("Method not allowed", 405);
};

export const config: Config = {
  path: "/api/reviews",
};
