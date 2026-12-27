import crypto from "node:crypto";
import type { Config, Context } from "@netlify/functions";
import { db, withTransaction } from "./_lib/db.mts";
import { hashPassword, revokeAllUserSessions, sha256 } from "./_lib/auth.mts";
import { logAudit } from "./_lib/audit.mts";
import { getClientIp, jsonError, jsonResponse, parseJsonBody } from "./_lib/http.mts";
import { forgotPasswordSchema } from "./_lib/validation.mts";

export default async (req: Request, context: Context) => {
  if (req.method !== "POST") {
    return jsonError("Method not allowed", 405);
  }

  try {
    const body = await parseJsonBody(req, forgotPasswordSchema);
    const ipAddress = getClientIp(req, context);

    if (body.action === "request") {
      const email = body.email.toLowerCase();
      const [user] = await db.sql<{ id: number; property_id: number }>`
        SELECT id, property_id FROM users WHERE LOWER(email) = ${email} AND is_active = TRUE LIMIT 1
      `;

      const genericMessage =
        "If an account exists for this email, password reset instructions have been processed.";

      if (!user) {
        return jsonResponse({ message: genericMessage });
      }

      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = sha256(rawToken);

      await withTransaction(async (tx) => {
        await tx.query(
          `UPDATE password_resets SET used = TRUE WHERE user_id = $1 AND used = FALSE`,
          [user.id]
        );
        await tx.query(
          `INSERT INTO password_resets (user_id, token, expires_at)
           VALUES ($1, $2, NOW() + INTERVAL '30 minutes')`,
          [user.id, tokenHash]
        );
        await logAudit(
          {
            propertyId: Number(user.property_id),
            actorEmail: email,
            action: "auth.password_reset_requested",
            entityType: "user",
            entityId: user.id,
            ipAddress,
          },
          tx
        );
      });

      const allowDemo =
        Netlify.env.get("ALLOW_DEMO_RESET_TOKEN") === "true" &&
        Netlify.env.get("CONTEXT") !== "production";

      return jsonResponse(
        allowDemo
          ? { message: genericMessage, demoResetToken: rawToken }
          : { message: genericMessage }
      );
    }

    // Reset password using raw token matched against SHA-256 hash in DB
    const tokenHash = sha256(body.token);
    const newPasswordHash = await hashPassword(body.newPassword);

    const resetUser = await withTransaction(async (tx) => {
      const resetRes = await tx.query(
        `SELECT pr.id, pr.user_id, u.property_id, u.email
         FROM password_resets pr
         JOIN users u ON u.id = pr.user_id
         WHERE pr.token = $1 AND pr.used = FALSE AND pr.expires_at > NOW()
         FOR UPDATE`,
        [tokenHash]
      );
      const row = resetRes.rows[0];
      if (!row) {
        throw jsonError("Invalid or expired reset token", 400);
      }

      await tx.query(
        `UPDATE users
         SET password_hash = $1, failed_login_attempts = 0, locked_until = NULL
         WHERE id = $2`,
        [newPasswordHash, row.user_id]
      );
      await tx.query(`UPDATE password_resets SET used = TRUE WHERE id = $1`, [row.id]);
      await logAudit(
        {
          propertyId: Number(row.property_id),
          actorEmail: row.email,
          action: "auth.password_reset_completed",
          entityType: "user",
          entityId: row.user_id,
          ipAddress,
        },
        tx
      );
      return row;
    });

    await revokeAllUserSessions(Number(resetUser.user_id));

    return jsonResponse({
      message: "Your password has been updated and all previous sessions were signed out.",
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("Forgot password error:", err);
    return jsonError("Internal server error", 500);
  }
};

export const config: Config = {
  path: "/api/auth/forgot-password",
  rateLimit: {
    action: "rate_limit",
    aggregateBy: "ip",
    windowSize: 300,
    windowLimit: 5,
  },
};
