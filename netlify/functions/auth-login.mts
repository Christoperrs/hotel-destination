import type { Config } from "@netlify/functions";
import { getDatabase } from "@netlify/database";
import { verifyPassword, signToken, jsonError } from "./_lib/auth.mts";

const db = getDatabase();

export default async (req: Request) => {
  if (req.method !== "POST") {
    return jsonError("Method not allowed", 405);
  }

  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!email || !password) {
      return jsonError("Email and password are required", 400);
    }

    const rows = await db.sql<{
      id: number;
      email: string;
      password_hash: string;
      first_name: string;
      last_name: string;
      phone: string | null;
      role: "admin" | "guest";
      created_at: string;
    }>`
      SELECT id, email, password_hash, first_name, last_name, phone, role, created_at
      FROM users
      WHERE LOWER(email) = ${email}
      LIMIT 1
    `;

    const user = rows[0];
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return jsonError("Invalid email or password", 401);
    }

    const payload = {
      id: user.id,
      email: user.email,
      firstName: user.first_name,
      lastName: user.last_name,
      role: user.role,
    };

    const token = signToken(payload);

    return Response.json({
      token,
      user: {
        ...payload,
        phone: user.phone,
        createdAt: user.created_at,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    return jsonError("Internal server error", 500);
  }
};

export const config: Config = {
  path: "/api/auth/login",
};
