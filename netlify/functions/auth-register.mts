import type { Config, Context } from "@netlify/functions";
import { withTransaction } from "./_lib/db.mts";
import { createSession, hashPassword } from "./_lib/auth.mts";
import { resolveProperty } from "./_lib/tenant.mts";
import { logAudit } from "./_lib/audit.mts";
import { getClientIp, jsonError, jsonResponse, parseJsonBody } from "./_lib/http.mts";
import { registerSchema } from "./_lib/validation.mts";

export default async (req: Request, context: Context) => {
  if (req.method !== "POST") {
    return jsonError("Method not allowed", 405);
  }

  try {
    const body = await parseJsonBody(req, registerSchema);
    const property = await resolveProperty(req);
    const email = body.email.toLowerCase();
    const ipAddress = getClientIp(req, context);
    const passwordHash = await hashPassword(body.password);

    const created = await withTransaction(async (tx) => {
      const existing = await tx.query(
        `SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1`,
        [email]
      );
      if (existing.rows.length > 0) {
        throw jsonError("An account with this email already exists", 409);
      }

      const userRes = await tx.query(
        `INSERT INTO users (property_id, email, password_hash, first_name, last_name, phone, role, is_active, last_login_at)
         VALUES ($1, $2, $3, $4, $5, $6, 'guest', TRUE, NOW())
         RETURNING id, property_id, email, first_name, last_name, phone, role, is_active, created_at`,
        [property.id, email, passwordHash, body.firstName, body.lastName, body.phone || null]
      );
      const user = userRes.rows[0];

      await tx.query(
        `INSERT INTO guest_profiles (property_id, user_id, full_name, email, phone)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (property_id, email)
         DO UPDATE SET user_id = EXCLUDED.user_id, full_name = EXCLUDED.full_name, phone = COALESCE(EXCLUDED.phone, guest_profiles.phone), updated_at = NOW()`,
        [property.id, user.id, `${body.firstName} ${body.lastName}`, email, body.phone || null]
      );

      await logAudit(
        {
          propertyId: property.id,
          actorEmail: email,
          actorRole: "guest",
          action: "auth.register",
          entityType: "user",
          entityId: user.id,
          ipAddress,
        },
        tx
      );

      return user;
    });

    await createSession(
      {
        id: Number(created.id),
        email: created.email,
        firstName: created.first_name,
        lastName: created.last_name,
        role: "guest",
        propertyId: property.id,
      },
      req,
      context
    );

    return jsonResponse(
      {
        user: {
          id: String(created.id),
          email: created.email,
          firstName: created.first_name,
          lastName: created.last_name,
          phone: created.phone || "",
          role: created.role,
          propertyId: property.id,
          propertySlug: property.slug,
          isActive: created.is_active,
          createdAt: created.created_at,
        },
      },
      201
    );
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("Register error:", err);
    return jsonError("Internal server error", 500);
  }
};

export const config: Config = {
  path: "/api/auth/register",
  rateLimit: {
    action: "rate_limit",
    aggregateBy: "ip",
    windowSize: 300,
    windowLimit: 5,
  },
};
