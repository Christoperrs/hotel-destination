import { cacheHeaders, purgeCache } from "@netlify/cache";
import type { Context } from "@netlify/functions";
import type { ZodSchema } from "zod";

export const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
};

const NO_STORE_HEADERS: Record<string, string> = {
  "Cache-Control": "private, no-store, max-age=0",
};

export function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...SECURITY_HEADERS,
      ...NO_STORE_HEADERS,
      ...extraHeaders,
    },
  });
}

export function jsonError(
  message: string,
  status = 400,
  details?: unknown
): Response {
  const payload = details ? { error: message, details } : { error: message };
  return jsonResponse(payload, status);
}

export function publicCachedJson(
  data: unknown,
  options: {
    tags: string[];
    varyQuery?: string[];
    ttl?: number;
    swr?: number;
    status?: number;
  }
): Response {
  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    ...SECURITY_HEADERS,
    ...cacheHeaders({
      ttl: options.ttl ?? 60,
      swr: options.swr ?? 300,
      durable: true,
      tags: options.tags,
      vary: options.varyQuery && options.varyQuery.length > 0
        ? { query: options.varyQuery, header: ["X-Property-Slug"] }
        : { header: ["X-Property-Slug"] },
    }),
  };
  return new Response(JSON.stringify(data), {
    status: options.status ?? 200,
    headers,
  });
}

export async function safePurgeTags(tags: string[]): Promise<void> {
  if (!tags || tags.length === 0) return;
  try {
    await purgeCache({ tags });
  } catch (err) {
    // Non-fatal in local dev or when purge token is absent outside deployed functions.
    console.warn("Cache purge skipped:", err instanceof Error ? err.message : err);
  }
}

export async function parseJsonBody<T>(
  req: Request,
  schema: ZodSchema<T>,
  maxBytes = 65536
): Promise<T> {
  const contentLength = Number(req.headers.get("content-length") || 0);
  if (contentLength > maxBytes) {
    throw jsonError("Request payload too large", 413);
  }

  let rawText: string;
  try {
    rawText = await req.text();
  } catch {
    throw jsonError("Unable to read request body", 400);
  }

  if (rawText.length > maxBytes) {
    throw jsonError("Request payload too large", 413);
  }

  let parsedJson: unknown;
  try {
    parsedJson = rawText ? JSON.parse(rawText) : {};
  } catch {
    throw jsonError("Invalid JSON body", 400);
  }

  const result = schema.safeParse(parsedJson);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    const message = firstIssue
      ? `${firstIssue.path.join(".") || "input"}: ${firstIssue.message}`
      : "Validation failed";
    throw jsonError(message, 400, result.error.flatten().fieldErrors);
  }

  return result.data;
}

export function verifyCsrfOrigin(req: Request): void {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return;
  }

  const origin = req.headers.get("origin");
  if (!origin) {
    // Non-browser clients (curl, server-to-server) omit Origin.
    return;
  }

  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    throw jsonError("Forbidden: Invalid Origin header", 403);
  }

  const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim().toLowerCase();
  const hostHeader = req.headers.get("host")?.trim().toLowerCase();
  let urlHost = "";
  try {
    urlHost = new URL(req.url).host.toLowerCase();
  } catch {
    // ignore
  }

  const allowedHosts = new Set([forwardedHost, hostHeader, urlHost].filter(Boolean));
  if (allowedHosts.size > 0 && !allowedHosts.has(originHost)) {
    throw jsonError("Forbidden: Cross-origin request blocked", 403);
  }
}

export function getClientIp(req: Request, context?: Context): string {
  if (context?.ip) return context.ip;
  const nf = req.headers.get("x-nf-client-connection-ip");
  if (nf) return nf.trim();
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return "unknown";
}

export function parsePagination(
  url: URL,
  defaultLimit = 25,
  maxLimit = 100
): { page: number; limit: number; offset: number } {
  const rawPage = Number(url.searchParams.get("page") || 1);
  const rawLimit = Number(url.searchParams.get("limit") || defaultLimit);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(maxLimit, Math.floor(rawLimit))
      : defaultLimit;
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}
