import { db } from "./db.mts";
import { jsonError } from "./http.mts";
import { isStaffRole } from "./validation.mts";
import type { AuthUser } from "./auth.mts";

export interface PropertyRecord {
  id: number;
  slug: string;
  name: string;
  plan: "starter" | "professional" | "enterprise";
  subscriptionStatus: "trial" | "active" | "past_due" | "suspended";
  maxRoomUnits: number;
  maxStaff: number;
  currency: string;
  taxRate: number;
  timezone: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  brandColor: string;
  trialEndsAt: string | null;
  createdAt: string;
}

export function mapProperty(row: any): PropertyRecord {
  return {
    id: Number(row.id),
    slug: row.slug,
    name: row.name,
    plan: row.plan,
    subscriptionStatus: row.subscription_status,
    maxRoomUnits: Number(row.max_room_units),
    maxStaff: Number(row.max_staff),
    currency: row.currency || "USD",
    taxRate: Number(row.tax_rate ?? 0.12),
    timezone: row.timezone || "America/New_York",
    contactEmail: row.contact_email,
    contactPhone: row.contact_phone || "",
    address: row.address || "",
    brandColor: row.brand_color || "#db8619",
    trialEndsAt: row.trial_ends_at || null,
    createdAt: row.created_at,
  };
}

export async function resolveProperty(
  req: Request,
  authUser?: AuthUser | null
): Promise<PropertyRecord> {
  const url = new URL(req.url);
  const requestedSlug = (
    req.headers.get("x-property-slug") ||
    url.searchParams.get("property") ||
    ""
  )
    .trim()
    .toLowerCase();

  let row: any;

  // Non-super_admin staff are strictly locked to their own tenant property.
  if (authUser && isStaffRole(authUser.role) && authUser.role !== "super_admin") {
    const rows = await db.sql`
      SELECT * FROM properties WHERE id = ${authUser.propertyId} LIMIT 1
    `;
    row = rows[0];
  } else {
    const slug = requestedSlug || authUser?.propertySlug || "luxestay";
    const rows = await db.sql`
      SELECT * FROM properties WHERE LOWER(slug) = ${slug} LIMIT 1
    `;
    row = rows[0];
  }

  if (!row) {
    throw jsonError("Hotel property not found", 404);
  }

  const property = mapProperty(row);
  if (
    property.subscriptionStatus === "suspended" &&
    authUser?.role !== "super_admin"
  ) {
    throw jsonError("This hotel workspace is currently suspended", 403);
  }

  return property;
}
