import type { Config } from "@netlify/functions";
import { getDatabase } from "@netlify/database";
import { requireAdmin, jsonError } from "./_lib/auth.mts";

const db = getDatabase();

export default async (req: Request) => {
  if (req.method === "GET") {
    try {
      requireAdmin(req);
      const rows = await db.sql`
        SELECT * FROM contact_messages ORDER BY created_at DESC
      `;
      return Response.json(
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
      const body = await req.json();
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim();
      const phone = body.phone ? String(body.phone).trim() : null;
      const subject = String(body.subject || "General Inquiry").trim();
      const message = String(body.message || "").trim();

      if (!name || !email || !message) {
        return jsonError("Name, email, and message are required", 400);
      }

      const [created] = await db.sql`
        INSERT INTO contact_messages (name, email, phone, subject, message)
        VALUES (${name}, ${email}, ${phone}, ${subject}, ${message})
        RETURNING *
      `;

      return Response.json(
        {
          id: String(created.id),
          message: "Thank you for contacting LuxeStay. We will respond shortly.",
        },
        { status: 201 }
      );
    } catch (err) {
      console.error("POST /api/contact error:", err);
      return jsonError("Failed to send message", 500);
    }
  }

  if (req.method === "PATCH") {
    try {
      requireAdmin(req);
      const body = await req.json();
      const id = Number(body.id);
      const status = body.status;
      if (!id || !["new", "read", "replied"].includes(status)) {
        return jsonError("Valid id and status required", 400);
      }
      const [updated] = await db.sql`
        UPDATE contact_messages SET status = ${status} WHERE id = ${id} RETURNING *
      `;
      if (!updated) return jsonError("Message not found", 404);
      return Response.json({ id: String(updated.id), status: updated.status });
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
};
