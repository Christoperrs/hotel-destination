import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import type { Context } from "@netlify/functions";
import { db } from "./db.mts";
import { getClientIp, jsonError, verifyCsrfOrigin } from "./http.mts";
import { hasRole, type UserRole } from "./validation.mts";

export const SESSION_COOKIE = "luxestay_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface AuthUser {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  role: UserRole;
  propertyId: number;
  propertySlug: string;
  sessionId: string;
}

interface JwtClaims {
  sid: string;
  uid: number;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  propertyId: number;
}

function getJwtSecret(): string {
  const secret = Netlify.env.get("JWT_SECRET") || process.env.JWT_SECRET;
  const deployContext = Netlify.env.get("CONTEXT") || process.env.CONTEXT || "";

  if (secret && secret.length >= 32) {
    return secret;
  }

  if (deployContext === "production") {
    throw new Error(
      "SECURITY ERROR: JWT_SECRET environment variable must be configured with at least 32 characters in production."
    );
  }

  if (secret && secret.length > 0 && deployContext !== "production") {
    console.warn("WARNING: JWT_SECRET is shorter than 32 characters.");
    return secret;
  }

  // Only permitted outside production (local dev / test environments).
  return "luxestay-local-dev-only-secret-change-before-deploy-32b";
}

export function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

function isSecureRequest(req: Request): boolean {
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0].trim() === "https";
  return req.url.startsWith("https://");
}

export async function createSession(
  user: {
    id: number;
    email: string;
    firstName: string;
    lastName: string;
    role: UserRole;
    propertyId: number;
  },
  req: Request,
  context: Context
): Promise<{ sessionId: string; token: string }> {
  const sessionId = crypto.randomUUID();
  const claims: JwtClaims = {
    sid: sessionId,
    uid: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    propertyId: user.propertyId,
  };

  const token = jwt.sign(claims, getJwtSecret(), {
    expiresIn: SESSION_MAX_AGE_SECONDS,
  });
  const tokenHash = sha256(token);
  const ipAddress = getClientIp(req, context);
  const userAgent = (req.headers.get("user-agent") || "").slice(0, 500);

  await db.sql`
    INSERT INTO sessions (id, user_id, property_id, token_hash, ip_address, user_agent, expires_at)
    VALUES (
      ${sessionId},
      ${user.id},
      ${user.propertyId},
      ${tokenHash},
      ${ipAddress},
      ${userAgent},
      NOW() + INTERVAL '7 days'
    )
  `;

  context.cookies.set({
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "Lax",
    secure: isSecureRequest(req),
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });

  return { sessionId, token };
}

export function clearSessionCookie(context: Context): void {
  context.cookies.delete({ name: SESSION_COOKIE, path: "/" });
}

export async function revokeSession(sessionId: string): Promise<void> {
  await db.sql`
    UPDATE sessions
    SET revoked_at = NOW()
    WHERE id = ${sessionId} AND revoked_at IS NULL
  `;
}

export async function revokeAllUserSessions(userId: number): Promise<void> {
  await db.sql`
    UPDATE sessions
    SET revoked_at = NOW()
    WHERE user_id = ${userId} AND revoked_at IS NULL
  `;
}

export async function getAuthUser(
  req: Request,
  context: Context
): Promise<AuthUser | null> {
  const cookieToken = context.cookies.get(SESSION_COOKIE);
  const authHeader = req.headers.get("authorization");
  const bearerToken =
    authHeader && authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";

  const usingCookie = Boolean(cookieToken);
  const token = cookieToken || bearerToken;
  if (!token) return null;

  // Enforce CSRF Origin check whenever authenticating via browser cookies on mutations
  if (usingCookie) {
    verifyCsrfOrigin(req);
  }

  let claims: JwtClaims;
  try {
    claims = jwt.verify(token, getJwtSecret()) as JwtClaims;
  } catch {
    return null;
  }

  if (!claims?.sid || !claims?.uid) return null;

  const tokenHash = sha256(token);
  const rows = await db.sql<{
    id: number;
    email: string;
    first_name: string;
    last_name: string;
    phone: string | null;
    role: UserRole;
    property_id: number;
    property_slug: string;
    session_id: string;
  }>`
    SELECT
      u.id,
      u.email,
      u.first_name,
      u.last_name,
      u.phone,
      u.role,
      u.property_id,
      p.slug AS property_slug,
      s.id AS session_id
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    JOIN properties p ON p.id = u.property_id
    WHERE s.id = ${claims.sid}
      AND s.token_hash = ${tokenHash}
      AND s.revoked_at IS NULL
      AND s.expires_at > NOW()
      AND u.is_active = TRUE
    LIMIT 1
  `;

  const row = rows[0];
  if (!row) return null;

  return {
    id: Number(row.id),
    email: row.email,
    firstName: row.first_name,
    lastName: row.last_name,
    phone: row.phone,
    role: row.role,
    propertyId: Number(row.property_id),
    propertySlug: row.property_slug,
    sessionId: row.session_id,
  };
}

export async function requireAuth(
  req: Request,
  context: Context
): Promise<AuthUser> {
  const user = await getAuthUser(req, context);
  if (!user) {
    throw jsonError("Unauthorized: Please sign in", 401);
  }
  return user;
}

export async function requireRoles(
  req: Request,
  context: Context,
  allowedRoles: UserRole[]
): Promise<AuthUser> {
  const user = await requireAuth(req, context);
  if (!hasRole(user.role, allowedRoles)) {
    throw jsonError("Forbidden: Insufficient permissions", 403);
  }
  return user;
}
