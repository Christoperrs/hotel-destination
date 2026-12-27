import type { Config, Context } from "@netlify/functions";
import { db } from "./_lib/db.mts";
import { hashPassword, requireRoles, revokeAllUserSessions } from "./_lib/auth.mts";
import { resolveProperty } from "./_lib/tenant.mts";
import { logAudit } from "./_lib/audit.mts";
import {
  getClientIp,
  jsonError,
  jsonResponse,
  parseJsonBody,
  parsePagination,
} from "./_lib/http.mts";
import { createUserSchema, updateUserSchema } from "./_lib/validation.mts";

function mapUser(u: any) {
  return {
    id: String(u.id),
    propertyId: Number(u.property_id),
    email: u.email,
    firstName: u.first_name,
    lastName: u.last_name,
    phone: u.phone || "",
    role: u.role,
    isActive: Boolean(u.is_active),
    lastLoginAt: u.last_login_at || null,
    createdAt: u.created_at,
  };
}

export default async (req: Request, context: Context) => {
  try {
    const user = await requireRoles(req, context, ["property_admin", "manager"]);
    const property = await resolveProperty(req, user);
    const ipAddress = getClientIp(req, context);

    if (req.method === "GET") {
      const url = new URL(req.url);
      const { page, limit, offset } = parsePagination(url, 30, 100);
      const search = (url.searchParams.get("search") || "").trim().toLowerCase();

      const params: unknown[] = [property.id];
      const conditions: string[] = [`property_id = $1`];

      if (search) {
        params.push(`%${search}%`);
        conditions.push(
          `(LOWER(email) LIKE $${params.length} OR LOWER(first_name) LIKE $${params.length} OR LOWER(last_name) LIKE $${params.length})`
        );
      }

      const where = conditions.join(" AND ");
      const client = await db.pool.connect();
      try {
        const countRes = await (client as any).query(
          `SELECT COUNT(*)::int AS total FROM users WHERE ${where}`,
          params
        );
        const total = Number(countRes.rows[0]?.total || 0);

        const dataParams = [...params, limit, offset];
        const rowsRes = await (client as any).query(
          `SELECT id, property_id, email, first_name, last_name, phone, role, is_active, last_login_at, created_at
           FROM users
           WHERE ${where}
           ORDER BY created_at DESC
           LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
          dataParams
        );

        return jsonResponse({
          items: rowsRes.rows.map(mapUser),
          total,
          page,
          limit,
        });
      } finally {
        client.release();
      }
    }

    if (req.method === "POST") {
      if (user.role !== "super_admin" && user.role !== "property_admin" && user.role !== "admin") {
        return jsonError("Forbidden: Only property admins may create accounts", 403);
      }

      const body = await parseJsonBody(req, createUserSchema);
      const email = body.email.toLowerCase();

      if (body.role !== "guest") {
        const [staffCountRow] = await db.sql<{ cnt: number }>`
          SELECT COUNT(*)::int AS cnt
          FROM users
          WHERE property_id = ${property.id} AND role != 'guest' AND is_active = TRUE
        `;
        if (Number(staffCountRow?.cnt || 0) >= property.maxStaff) {
          return jsonError(
            `SaaS quota reached: maximum ${property.maxStaff} active staff allowed on ${property.plan} plan`,
            403
          );
        }
      }

      const existing = await db.sql`
        SELECT id FROM users WHERE LOWER(email) = ${email} LIMIT 1
      `;
      if (existing.length > 0) {
        return jsonError("Email already registered", 409);
      }

      const passwordHash = await hashPassword(body.password);
      const [created] = await db.sql`
        INSERT INTO users (property_id, email, password_hash, first_name, last_name, phone, role, is_active)
        VALUES (${property.id}, ${email}, ${passwordHash}, ${body.firstName}, ${body.lastName}, ${body.phone || null}, ${body.role}, TRUE)
        RETURNING id, property_id, email, first_name, last_name, phone, role, is_active, last_login_at, created_at
      `;

      await logAudit({
        propertyId: property.id,
        actor: user,
        action: "user.created",
        entityType: "user",
        entityId: created.id,
        ipAddress,
        metadata: { email, role: body.role },
      });

      return jsonResponse(mapUser(created), 201);
    }

    if (req.method === "PATCH") {
      if (user.role !== "super_admin" && user.role !== "property_admin" && user.role !== "admin") {
        return jsonError("Forbidden: Only property admins may modify users", 403);
      }

      const body = await parseJsonBody(req, updateUserSchema);
      const [existing] = await db.sql`
        SELECT * FROM users WHERE id = ${body.id} AND property_id = ${property.id} LIMIT 1
      `;
      if (!existing) return jsonError("User not found", 404);

      if (Number(existing.id) === user.id) {
        if (body.isActive === false) {
          return jsonError("You cannot deactivate your own account", 400);
        }
        if (body.role && body.role !== existing.role) {
          return jsonError("You cannot change your own role", 400);
        }
      }

      if (existing.role === "super_admin" && user.role !== "super_admin") {
        return jsonError("Cannot modify a super administrator account", 403);
      }

      const nextRole =
        existing.role === "super_admin" ? "super_admin" : body.role ?? existing.role;
      const nextActive = body.isActive !== undefined ? body.isActive : existing.is_active;

      const [updated] = await db.sql`
        UPDATE users
        SET
          first_name = ${body.firstName ?? existing.first_name},
          last_name = ${body.lastName ?? existing.last_name},
          phone = ${body.phone !== undefined ? body.phone : existing.phone},
          role = ${nextRole},
          is_active = ${nextActive}
        WHERE id = ${body.id} AND property_id = ${property.id}
        RETURNING id, property_id, email, first_name, last_name, phone, role, is_active, last_login_at, created_at
      `;

      // Force re-login if role or active state changed
      if (nextRole !== existing.role || nextActive !== existing.is_active) {
        await revokeAllUserSessions(Number(updated.id));
      }

      await logAudit({
        propertyId: property.id,
        actor: user,
        action: "user.updated",
        entityType: "user",
        entityId: updated.id,
        ipAddress,
        metadata: { role: nextRole, isActive: nextActive },
      });

      return jsonResponse(mapUser(updated));
    }

    if (req.method === "DELETE") {
      if (user.role !== "super_admin" && user.role !== "property_admin" && user.role !== "admin") {
        return jsonError("Forbidden: Only property admins may delete users", 403);
      }

      const id = Number(new URL(req.url).searchParams.get("id"));
      if (!id) return jsonError("User ID is required", 400);
      if (id === user.id) return jsonError("You cannot delete your own account", 400);

      const [target] = await db.sql`
        SELECT id, email, role FROM users WHERE id = ${id} AND property_id = ${property.id} LIMIT 1
      `;
      if (!target) return jsonError("User not found", 404);
      if (target.role === "super_admin" && user.role !== "super_admin") {
        return jsonError("Cannot delete a super administrator account", 403);
      }

      await revokeAllUserSessions(id);
      await db.sql`DELETE FROM users WHERE id = ${id} AND property_id = ${property.id}`;

      await logAudit({
        propertyId: property.id,
        actor: user,
        action: "user.deleted",
        entityType: "user",
        entityId: id,
        ipAddress,
        metadata: { deletedEmail: target.email },
      });

      return jsonResponse({ deleted: true, id: String(id) });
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
