import type { Config, Context } from "@netlify/functions";
import { db } from "./_lib/db.mts";
import { createSession, verifyPassword } from "./_lib/auth.mts";
import { logAudit } from "./_lib/audit.mts";
import { getClientIp, jsonError, jsonResponse, parseJsonBody } from "./_lib/http.mts";
import { loginSchema, type UserRole } from "./_lib/validation.mts";

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MINUTES = 15;

export default async (req: Request, context: Context) => {
  if (req.method !== "POST") {
    return jsonError("Method not allowed", 405);
  }

  try {
    const body = await parseJsonBody(req, loginSchema);
    const email = body.email.toLowerCase();
    const ipAddress = getClientIp(req, context);

    const rows = await db.sql<{
      id: number;
      email: string;
      password_hash: string;
      first_name: string;
      last_name: string;
      phone: string | null;
      role: UserRole;
      property_id: number;
      property_slug: string;
      is_active: boolean;
      failed_login_attempts: number;
      locked_until: string | null;
      created_at: string;
    }>`
      SELECT
        u.id, u.email, u.password_hash, u.first_name, u.last_name, u.phone,
        u.role, u.property_id, p.slug AS property_slug, u.is_active,
        u.failed_login_attempts, u.locked_until, u.created_at
      FROM users u
      JOIN properties p ON p.id = u.property_id
      WHERE LOWER(u.email) = ${email}
      LIMIT 1
    `;

    const user = rows[0];
    if (!user) {
      return jsonError("Invalid email or password", 401);
    }

    if (!user.is_active) {
      await logAudit({
        propertyId: Number(user.property_id),
        actorEmail: user.email,
        actorRole: user.role,
        action: "auth.login_blocked_inactive",
        entityType: "user",
        entityId: user.id,
        ipAddress,
      });
      return jsonError("Your account has been deactivated. Contact your administrator.", 403);
    }

    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      await logAudit({
        propertyId: Number(user.property_id),
        actorEmail: user.email,
        actorRole: user.role,
        action: "auth.login_blocked_locked",
        entityType: "user",
        entityId: user.id,
        ipAddress,
      });
      return jsonError(
        "Account temporarily locked due to multiple failed sign-in attempts. Please try again later.",
        429
      );
    }

    const valid = await verifyPassword(body.password, user.password_hash);
    if (!valid) {
      const nextAttempts = Number(user.failed_login_attempts || 0) + 1;
      const shouldLock = nextAttempts >= MAX_FAILED_ATTEMPTS;

      if (shouldLock) {
        await db.sql`
          UPDATE users
          SET
            failed_login_attempts = ${nextAttempts},
            locked_until = NOW() + (${LOCK_DURATION_MINUTES} || ' minutes')::interval
          WHERE id = ${user.id}
        `;
      } else {
        await db.sql`
          UPDATE users
          SET failed_login_attempts = ${nextAttempts}
          WHERE id = ${user.id}
        `;
      }

      await logAudit({
        propertyId: Number(user.property_id),
        actorEmail: user.email,
        actorRole: user.role,
        action: "auth.login_failed",
        entityType: "user",
        entityId: user.id,
        ipAddress,
        metadata: { attempts: nextAttempts, locked: shouldLock },
      });

      return jsonError("Invalid email or password", 401);
    }

    await db.sql`
      UPDATE users
      SET failed_login_attempts = 0, locked_until = NULL, last_login_at = NOW()
      WHERE id = ${user.id}
    `;

    await createSession(
      {
        id: Number(user.id),
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name,
        role: user.role,
        propertyId: Number(user.property_id),
      },
      req,
      context
    );

    await logAudit({
      propertyId: Number(user.property_id),
      actorEmail: user.email,
      actorRole: user.role,
      action: "auth.login",
      entityType: "user",
      entityId: user.id,
      ipAddress,
    });

    return jsonResponse({
      user: {
        id: String(user.id),
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name,
        phone: user.phone || "",
        role: user.role,
        propertyId: Number(user.property_id),
        propertySlug: user.property_slug,
        isActive: user.is_active,
        createdAt: user.created_at,
      },
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("Login error:", err);
    return jsonError("Internal server error", 500);
  }
};

export const config: Config = {
  path: "/api/auth/login",
  rateLimit: {
    action: "rate_limit",
    aggregateBy: "ip",
    windowSize: 60,
    windowLimit: 10,
  },
};
