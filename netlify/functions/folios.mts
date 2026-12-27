import type { Config, Context } from "@netlify/functions";
import { db, withTransaction } from "./_lib/db.mts";
import { requireAuth, requireRoles } from "./_lib/auth.mts";
import { resolveProperty } from "./_lib/tenant.mts";
import { logAudit } from "./_lib/audit.mts";
import { getClientIp, jsonError, jsonResponse, parseJsonBody } from "./_lib/http.mts";
import { createFolioItemSchema, isStaffRole } from "./_lib/validation.mts";

async function recalculateBookingAndInvoice(tx: any, bookingId: number, taxRate: number) {
  const bRes = await tx.query(`SELECT * FROM bookings WHERE id = $1 FOR UPDATE`, [bookingId]);
  const b = bRes.rows[0];
  if (!b) throw jsonError("Booking not found", 404);

  const sumRes = await tx.query(
    `SELECT COALESCE(SUM(total_amount), 0)::numeric AS extras FROM folio_items WHERE booking_id = $1`,
    [bookingId]
  );
  const extrasTotal = Math.round(Number(sumRes.rows[0]?.extras || 0) * 100) / 100;

  const baseSubtotal =
    Number(b.subtotal_amount || 0) > 0
      ? Number(b.subtotal_amount)
      : Math.max(0, Number(b.total_price) - Number(b.extras_total || 0));
  const discount = Number(b.discount_amount || 0);
  const taxable = Math.max(0, baseSubtotal - discount + extrasTotal);
  const tax = Math.round(taxable * taxRate * 100) / 100;
  const grandTotal = Math.round((taxable + tax) * 100) / 100;

  await tx.query(
    `UPDATE bookings
     SET extras_total = $1, tax_amount = $2, total_price = $3
     WHERE id = $4`,
    [extrasTotal, tax, grandTotal, bookingId]
  );

  const invRes = await tx.query(
    `SELECT * FROM invoices WHERE booking_id = $1 FOR UPDATE`,
    [bookingId]
  );
  const inv = invRes.rows[0];
  if (inv) {
    const amountPaid = Number(inv.amount_paid || 0);
    const invStatus =
      inv.status === "refunded"
        ? "refunded"
        : amountPaid >= grandTotal
        ? "paid"
        : amountPaid > 0
        ? "partially_paid"
        : "issued";

    await tx.query(
      `UPDATE invoices
       SET extras_subtotal = $1, tax_amount = $2, grand_total = $3, status = $4, updated_at = NOW()
       WHERE id = $5`,
      [extrasTotal, tax, grandTotal, invStatus, inv.id]
    );

    if (invStatus === "partially_paid" && b.payment_status === "paid") {
      await tx.query(`UPDATE bookings SET payment_status = 'unpaid' WHERE id = $1`, [bookingId]);
    }
  }

  return { extrasTotal, tax, grandTotal };
}

export default async (req: Request, context: Context) => {
  if (req.method === "GET") {
    try {
      const user = await requireAuth(req, context);
      const property = await resolveProperty(req, user);
      const bookingId = Number(new URL(req.url).searchParams.get("bookingId"));
      if (!bookingId) return jsonError("bookingId is required", 400);

      const [booking] = await db.sql`
        SELECT id, property_id, user_id, guest_email FROM bookings WHERE id = ${bookingId} LIMIT 1
      `;
      if (!booking) return jsonError("Booking not found", 404);

      const allowed =
        (isStaffRole(user.role) && (user.role === "super_admin" || Number(booking.property_id) === property.id)) ||
        booking.user_id === user.id ||
        booking.guest_email.toLowerCase() === user.email.toLowerCase();

      if (!allowed) return jsonError("Forbidden", 403);

      const items = await db.sql`
        SELECT fi.*, u.first_name || ' ' || u.last_name AS added_by_name
        FROM folio_items fi
        LEFT JOIN users u ON u.id = fi.added_by_user_id
        WHERE fi.booking_id = ${bookingId}
        ORDER BY fi.created_at ASC
      `;

      const [invoice] = await db.sql`
        SELECT * FROM invoices WHERE booking_id = ${bookingId} LIMIT 1
      `;

      return jsonResponse({
        items: items.map((i: any) => ({
          id: String(i.id),
          bookingId: String(i.booking_id),
          category: i.category,
          description: i.description,
          quantity: Number(i.quantity),
          unitPrice: Number(i.unit_price),
          totalAmount: Number(i.total_amount),
          addedByName: i.added_by_name || null,
          createdAt: i.created_at,
        })),
        invoice: invoice
          ? {
              invoiceNumber: invoice.invoice_number,
              roomSubtotal: Number(invoice.room_subtotal),
              extrasSubtotal: Number(invoice.extras_subtotal),
              discountAmount: Number(invoice.discount_amount),
              taxAmount: Number(invoice.tax_amount),
              grandTotal: Number(invoice.grand_total),
              amountPaid: Number(invoice.amount_paid),
              status: invoice.status,
            }
          : null,
      });
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("GET /api/folios error:", err);
      return jsonError("Failed to load folio", 500);
    }
  }

  if (req.method === "POST") {
    try {
      const user = await requireRoles(req, context, [
        "property_admin",
        "manager",
        "receptionist",
        "accountant",
      ]);
      const property = await resolveProperty(req, user);
      const body = await parseJsonBody(req, createFolioItemSchema);
      const totalAmount = Math.round(body.quantity * body.unitPrice * 100) / 100;

      const result = await withTransaction(async (tx) => {
        const bCheck = await tx.query(
          `SELECT id, property_id FROM bookings WHERE id = $1 AND property_id = $2 LIMIT 1`,
          [body.bookingId, property.id]
        );
        if (bCheck.rows.length === 0) throw jsonError("Booking not found", 404);

        const ins = await tx.query(
          `INSERT INTO folio_items (
            property_id, booking_id, category, description, quantity, unit_price, total_amount, added_by_user_id
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          RETURNING *`,
          [
            property.id,
            body.bookingId,
            body.category,
            body.description,
            body.quantity,
            body.unitPrice,
            totalAmount,
            user.id,
          ]
        );

        const totals = await recalculateBookingAndInvoice(tx, body.bookingId, property.taxRate);

        await logAudit(
          {
            propertyId: property.id,
            actor: user,
            action: "folio.item_added",
            entityType: "booking",
            entityId: body.bookingId,
            ipAddress: getClientIp(req, context),
            metadata: { description: body.description, totalAmount },
          },
          tx
        );

        return { item: ins.rows[0], totals };
      });

      return jsonResponse(
        {
          id: String(result.item.id),
          bookingId: String(result.item.booking_id),
          category: result.item.category,
          description: result.item.description,
          quantity: Number(result.item.quantity),
          unitPrice: Number(result.item.unit_price),
          totalAmount: Number(result.item.total_amount),
          totals: result.totals,
        },
        201
      );
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("POST /api/folios error:", err);
      return jsonError("Failed to add folio charge", 500);
    }
  }

  if (req.method === "DELETE") {
    try {
      const user = await requireRoles(req, context, [
        "property_admin",
        "manager",
        "accountant",
      ]);
      const property = await resolveProperty(req, user);
      const id = Number(new URL(req.url).searchParams.get("id"));
      if (!id) return jsonError("Folio item ID is required", 400);

      await withTransaction(async (tx) => {
        const del = await tx.query(
          `DELETE FROM folio_items WHERE id = $1 AND property_id = $2 RETURNING booking_id, description, total_amount`,
          [id, property.id]
        );
        if (del.rows.length === 0) throw jsonError("Folio item not found", 404);
        const row = del.rows[0];

        await recalculateBookingAndInvoice(tx, Number(row.booking_id), property.taxRate);

        await logAudit(
          {
            propertyId: property.id,
            actor: user,
            action: "folio.item_removed",
            entityType: "booking",
            entityId: row.booking_id,
            ipAddress: getClientIp(req, context),
            metadata: { description: row.description, totalAmount: Number(row.total_amount) },
          },
          tx
        );
      });

      return jsonResponse({ deleted: true });
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("DELETE /api/folios error:", err);
      return jsonError("Failed to remove folio item", 500);
    }
  }

  return jsonError("Method not allowed", 405);
};

export const config: Config = {
  path: "/api/folios",
};
