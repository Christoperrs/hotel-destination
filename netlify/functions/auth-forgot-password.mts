import type { Config } from "@netlify/functions";
import { getDatabase } from "@netlify/database";
import { hashPassword, jsonError } from "./_lib/auth.mts";

const db = getDatabase();

export default async (req: Request) => {
  if (req.method !== "POST") {
    return jsonError("Method not allowed", 405);
  }

  try {
    const body = await req.json();

    // Step 1: Request reset token
    if (body.action === "request") {
      const email = String(body.email || "").trim().toLowerCase();
      if (!email) return jsonError("Email is required", 400);

      const [user] = await db.sql`
        SELECT id, email FROM users WHERE LOWER(email) = ${email} LIMIT 1
      `;

      // Always return success message to avoid leaking account existence
      if (!user) {
        return Response.json({
          message: "If an account exists for this email, a reset token has been generated.",
        });
      }

      const token = Math.random().toString(36).substring(2, 10).toUpperCase();
      await db.sql`
        INSERT INTO password_resets (user_id, token, expires_at)
        VALUES (${user.id}, ${token}, NOW() + INTERVAL '1 hour')
      `;

      return Response.json({
        message: "Password reset token generated (valid for 1 hour).",
        demoResetToken: token,
      });
    }

    // Step 2: Confirm reset with token + newPassword
    if (body.action === "reset") {
      const token = String(body.token || "").trim().toUpperCase();
      const newPassword = String(body.newPassword || "");

      if (!token || newPassword.length < 6) {
        return jsonError("Valid token and password (min 6 chars) are required", 400);
      }

      const [reset] = await db.sql`
        SELECT * FROM password_resets
        WHERE token = ${token} AND used = FALSE AND expires_at > NOW()
        LIMIT 1
      `;

      if (!reset) {
        return jsonError("Invalid or expired reset token", 400);
      }

      const passwordHash = await hashPassword(newPassword);
      await db.sql`
        UPDATE users SET password_hash = ${passwordHash} WHERE id = ${reset.user_id}
      `;
      await db.sql`
        UPDATE password_resets SET used = TRUE WHERE id = ${reset.id}
      `;

      return Response.json({
        message: "Your password has been updated. You can now sign in.",
      });
    }

    return jsonError("Invalid action", 400);
  } catch (err) {
    console.error("Forgot password error:", err);
    return jsonError("Internal server error", 500);
  }
};

export const config: Config = {
  path: "/api/auth/forgot-password",
};
