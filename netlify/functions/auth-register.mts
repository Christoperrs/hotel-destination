import type { Config } from "@netlify/functions";
import { getDatabase } from "@netlify/database";
import { hashPassword, signToken, jsonError } from "./_lib/auth.mts";

const db = getDatabase();

export default async (req: Request) => {
  if (req.method !== "POST") {
    return jsonError("Method not allowed", 405);
  }

  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const firstName = String(body.firstName || "").trim();
    const lastName = String(body.lastName || "").trim();
    const phone = body.phone ? String(body.phone).trim() : null;

    if (!email || !password || !firstName || !lastName) {
      return jsonError("All required fields must be provided", 400);
    }

    if (password.length < 6) {
      return jsonError("Password must be at least 6 characters", 400);
    }

    const existing = await db.sql`
      SELECT id FROM users WHERE LOWER(email) = ${email} LIMIT 1
    `;
    if (existing.length > 0) {
      return jsonError("An account with this email already exists", 409);
    }

    const passwordHash = await hashPassword(password);

    const [created] = await db.sql<{
      id: number;
      email: string;
      first_name: string;
      last_name: string;
      phone: string | null;
      role: "admin" | "guest";
      created_at: string;
    }>`
      INSERT INTO users (email, password_hash, first_name, last_name, phone, role)
      VALUES (${email}, ${passwordHash}, ${firstName}, ${lastName}, ${phone}, 'guest')
      RETURNING id, email, first_name, last_name, phone, role, created_at
    `;

    const payload = {
      id: created.id,
      email: created.email,
      firstName: created.first_name,
      lastName: created.last_name,
      role: created.role,
    };

    const token = signToken(payload);

    return Response.json(
      {
        token,
        user: {
          ...payload,
          phone: created.phone,
          createdAt: created.created_at,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Register error:", err);
    return jsonError("Internal server error", 500);
  }
};

export const config: Config = {
  path: "/api/auth/register",
};
