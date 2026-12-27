import type { Config } from "@netlify/functions";
import { getDatabase } from "@netlify/database";
import { requireAuth, jsonError } from "./_lib/auth.mts";

const db = getDatabase();

export default async (req: Request) => {
  if (req.method !== "GET") {
    return jsonError("Method not allowed", 405);
  }

  try {
    const authUser = requireAuth(req);
    const rows = await db.sql<{
      id: number;
      email: string;
      first_name: string;
      last_name: string;
      phone: string | null;
      role: "admin" | "guest";
      created_at: string;
    }>`
      SELECT id, email, first_name, last_name, phone, role, created_at
      FROM users
      WHERE id = ${authUser.id}
      LIMIT 1
    `;

    const user = rows[0];
    if (!user) {
      return jsonError("User not found", 404);
    }

    return Response.json({
      user: {
        id: user.id,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name,
        phone: user.phone,
        role: user.role,
        createdAt: user.created_at,
      },
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("Auth me error:", err);
    return jsonError("Internal server error", 500);
  }
};

export const config: Config = {
  path: "/api/auth/me",
};
