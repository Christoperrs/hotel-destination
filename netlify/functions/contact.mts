import type { Config, Context } from "@netlify/functions";
import { db } from "./_lib/db.mts";
import { getAuthUser, requireRoles } from "./_lib/auth.mts";
import { resolveProperty } from "./_lib/tenant.mts";
import { logAudit } from "./_lib/audit.mts";
import { getClientIp, jsonError, jsonResponse, parseJsonBody } from "./_lib/http.mts";
import { contactSchema, STAFF_ROLES } from "./_lib/validation.mts";

export default async (req: Request, context: Context) => {
  if (req.method === "GET") {
    try {
      const user = await requireRoles(req, context, STAFF_ROLES);
      const property = await resolveProperty(req, user);
      const rows = await db.sql`
        SELECT * FROM contact_messages
        WHERE property_id = ${property.id}
        ORDER BY created_at DESC
        LIMIT 200
      `;
      return jsonResponse(
        rows.map((r: any) => ({
          id: String(r.id),
          name: r.name,
          email: r.email,
          phone: r.phone || "",
          subject: r.subject,
          message: r.message,
          status: r.status,
          createdAt: r.created_at,
        }))
      );
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("GET /api/contact error:", err);
      return jsonError("Failed to fetch messages", 500);
    }
  }

  if (req.method === "POST") {
    try {
      const authUser = await getAuthUser(req, context);
      const property = await resolveProperty(req, authUser);
      const body = await parseJsonBody(req, contactSchema);

      const [created] = await db.sql`
        INSERT INTO contact_messages (property_id, name, email, phone, subject, message)
        VALUES (${property.id}, ${body.name}, ${body.email}, ${body.phone || null}, ${body.subject}, ${body.message})
        RETURNING *
      `;

      return jsonResponse(
        {
          id: String(created.id),
          message: `Thank you for contacting ${property.name}. We will respond shortly.`,
        },
        201
      );
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("POST /api/contact error:", err);
      return jsonError("Failed to send message", 500);
    }
  }

  if (req.method === "PATCH") {
    try {
      const user = await requireRoles(req, context, STAFF_ROLES);
      const property = await resolveProperty(req, user);
      const body = await req.json();
      const id = Number(body.id);
      const status = body.status;
      if (!id || !["new", "read", "replied"].includes(status)) {
        return jsonError("Valid id and status required", 400);
      }

      const [updated] = await db.sql`
        UPDATE contact_messages
        SET status = ${status}
        WHERE id = ${id} AND property_id = ${property.id}
        RETURNING *
      `;
      if (!updated) return jsonError("Message not found", 404);

      await logAudit({
        propertyId: property.id,
        actor: user,
        action: "contact.status_updated",
        entityType: "contact_message",
        entityId: id,
        ipAddress: getClientIp(req, context),
        metadata: { status },
      });

      return jsonResponse({ id: String(updated.id), status: updated.status });
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("PATCH /api/contact error:", err);
      return jsonError("Failed to update message", 500);
    }
  }

  return jsonError("Method not allowed", 405);
};

export const config: Config = {
  path: "/api/contact",
  rateLimit: {
    action: "rate_limit",
    aggregateBy: "ip",
    windowSize: 60,
    windowLimit: 10,
  },
};
