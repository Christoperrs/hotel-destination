const PROPERTY_STORAGE_KEY = "activePropertySlug";

export function getActivePropertySlug(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const qp = params.get("property")?.trim().toLowerCase();
    if (qp) {
      localStorage.setItem(PROPERTY_STORAGE_KEY, qp);
      return qp;
    }
    return localStorage.getItem(PROPERTY_STORAGE_KEY) || "luxestay";
  } catch {
    return "luxestay";
  }
}

export function setActivePropertySlug(slug: string): void {
  try {
    localStorage.setItem(PROPERTY_STORAGE_KEY, slug.trim().toLowerCase());
  } catch {
    // ignore storage errors
  }
}

export function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (!headers.has("X-Property-Slug")) {
    headers.set("X-Property-Slug", getActivePropertySlug());
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: "include",
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }

  return data as T;
}
