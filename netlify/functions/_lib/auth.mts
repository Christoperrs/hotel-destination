import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import type { Context } from "@netlify/functions";

export interface JwtUserPayload {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  role: "admin" | "guest";
}

function getJwtSecret(): string {
  const secret =
    Netlify.env.get("JWT_SECRET") ||
    process.env.JWT_SECRET ||
    "luxestay-dev-secret-change-in-production";
  return secret;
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

export function signToken(payload: JwtUserPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: "7d" });
}

export function verifyToken(token: string): JwtUserPayload | null {
  try {
    return jwt.verify(token, getJwtSecret()) as JwtUserPayload;
  } catch {
    return null;
  }
}

export function getAuthUser(req: Request): JwtUserPayload | null {
  const authHeader = req.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  return verifyToken(token);
}

export function requireAuth(req: Request): JwtUserPayload {
  const user = getAuthUser(req);
  if (!user) {
    throw new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    });
  }
  return user;
}

export function requireAdmin(req: Request): JwtUserPayload {
  const user = requireAuth(req);
  if (user.role !== "admin") {
    throw new Response(JSON.stringify({ error: "Forbidden: Admin access required" }), {
      status: 403,
      headers: { "content-type": "application/json" },
    });
  }
  return user;
}

export function jsonError(message: string, status = 400): Response {
  return Response.json({ error: message }, { status });
}
