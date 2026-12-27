import type { Config, Context } from "@netlify/functions";
import { db } from "./_lib/db.mts";
import { requireAuth } from "./_lib/auth.mts";
import { mapProperty } from "./_lib/tenant.mts";
import { jsonError, jsonResponse } from "./_lib/http.mts";

export default async (req: Request, context: Context) => {
  if (req.method !== "GET") {
    return jsonError("Method not allowed", 405);
  }

  try {
    const authUser = await requireAuth(req, context);
    const [propRow] = await db.sql`
      SELECT * FROM properties WHERE id = ${authUser.propertyId} LIMIT 1
    `;

    return jsonResponse({
      user: {
        id: String(authUser.id),
        email: authUser.email,
        firstName: authUser.firstName,
        lastName: authUser.lastName,
        phone: authUser.phone || "",
        role: authUser.role,
        propertyId: authUser.propertyId,
        propertySlug: authUser.propertySlug,
      },
      property: propRow ? mapProperty(propRow) : null,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("Auth me error:", err);
    return jsonError("Internal server error", 500);
  }
};

export const config: Config = {
  path: "/api/auth/me",
};
