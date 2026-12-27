import type { Config } from "@netlify/functions";
import { getDatabase } from "@netlify/database";
import { requireAdmin, hashPassword, jsonError } from "./_lib/auth.mts";

const db = getDatabase();

export default async (req: Request) => {
  try {
    requireAdmin(req);

    if (req.method === "GET") {
      const rows = await db.sql`
        SELECT id, email, first_name, last_name, phone, role, created_at
        FROM users
        ORDER BY created_at DESC
      `;
      return Response.json(
        rows.map((u: any) => ({
          id: String(u.id),
          email: u.email,
          firstName: u.first_name,
          lastName: u.last_name,
          phone: u.phone || "",
          role: u.role,
          createdAt: u.created_at,
        }))
      );
    }

    if (req.method === "POST") {
      const body = await req.json();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const firstName = String(body.firstName || "").trim();
      const lastName = String(body.lastName || "").trim();
      const phone = body.phone ? String(body.phone).trim() : null;
      const role = body.role === "admin" ? "admin" : "guest";

      if (!email || !password || !firstName || !lastName) {
        return jsonError("Missing required user fields", 400);
      }

      const existing = await db.sql`SELECT id FROM users WHERE LOWER(email) = ${email}`;
      if (existing.length > 0) {
        return jsonError("Email already registered", 409);
      }

      const passwordHash = await hashPassword(password);
      const [created] = await db.sql`
        INSERT INTO users (email, password_hash, first_name, last_name, phone, role)
        VALUES (${email}, ${passwordHash}, ${firstName}, ${lastName}, ${phone}, ${role})
        RETURNING id, email, first_name, last_name, phone, role, created_at
      `;

      return Response.json(
        {
          id: String(created.id),
          email: created.email,
          firstName: created.first_name,
          lastName: created.last_name,
          phone: created.phone || "",
          role: created.role,
          createdAt: created.created_at,
        },
        { status: 201 }
      );
    }

    if (req.method === "PATCH") {
      const body = await req.json();
      const id = Number(body.id);
      if (!id) return jsonError("User ID is required", 400);

      const [existing] = await db.sql`SELECT * FROM users WHERE id = ${id}`;
      if (!existing) return jsonError("User not found", 404);

      const [updated] = await db.sql`
        UPDATE users
        SET
          first_name = ${body.firstName ?? existing.first_name},
          last_name = ${body.lastName ?? existing.last_name},
          phone = ${body.phone !== undefined ? body.phone : existing.phone},
          role = ${body.role === "admin" || body.role === "guest" ? body.role : existing.role}
        WHERE id = ${id}
        RETURNING id, email, first_name, last_name, phone, role, created_at
      `;

      return Response.json({
        id: String(updated.id),
        email: updated.email,
        firstName: updated.first_name,
        lastName: updated.last_name,
        phone: updated.phone || "",
        role: updated.role,
        createdAt: updated.created_at,
      });
    }

    if (req.method === "DELETE") {
      const url = new URL(req.url);
      const id = Number(url.searchParams.get("id"));
      if (!id) return jsonError("User ID is required", 400);

      await db.sql`DELETE FROM users WHERE id = ${id}`;
      return Response.json({ deleted: true, id: String(id) });
    }

    return jsonError("Method not allowed", 405);
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("/api/users error:", err);
    return jsonError("Internal server error", 500);
  }
};

export const config: Config = {
  path: "/api/users",
};
