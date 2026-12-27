import type { Config, Context } from "@netlify/functions";
import { db } from "./_lib/db.mts";
import { getAuthUser } from "./_lib/auth.mts";
import { jsonError, jsonResponse } from "./_lib/http.mts";
import { isStaffRole } from "./_lib/validation.mts";

export default async (req: Request, context: Context) => {
  if (req.method !== "GET") {
    return jsonError("Method not allowed", 405);
  }

  try {
    const authUser = await getAuthUser(req, context);
    const url = new URL(req.url);
    const bookingId = url.searchParams.get("bookingId");
    const bookingRef = url.searchParams.get("bookingRef");
    const email = (url.searchParams.get("email") || "").trim().toLowerCase();

    if (!bookingId && !bookingRef) {
      return jsonError("bookingId or bookingRef is required", 400);
    }

    const rows = bookingId
      ? await db.sql`
          SELECT
            b.*,
            r.name AS room_name,
            r.type AS room_type,
            ru.unit_number,
            p.name AS property_name,
            p.contact_email AS property_email,
            p.contact_phone AS property_phone,
            p.address AS property_address,
            p.currency AS property_currency,
            p.tax_rate AS property_tax_rate,
            inv.invoice_number,
            inv.room_subtotal,
            inv.extras_subtotal,
            inv.discount_amount AS inv_discount,
            inv.tax_amount AS inv_tax,
            inv.grand_total,
            inv.amount_paid,
            inv.status AS invoice_status,
            inv.issued_at
          FROM bookings b
          JOIN rooms r ON r.id = b.room_id
          JOIN properties p ON p.id = b.property_id
          LEFT JOIN room_units ru ON ru.id = b.room_unit_id
          LEFT JOIN invoices inv ON inv.booking_id = b.id
          WHERE b.id = ${Number(bookingId)}
          LIMIT 1
        `
      : await db.sql`
          SELECT
            b.*,
            r.name AS room_name,
            r.type AS room_type,
            ru.unit_number,
            p.name AS property_name,
            p.contact_email AS property_email,
            p.contact_phone AS property_phone,
            p.address AS property_address,
            p.currency AS property_currency,
            p.tax_rate AS property_tax_rate,
            inv.invoice_number,
            inv.room_subtotal,
            inv.extras_subtotal,
            inv.discount_amount AS inv_discount,
            inv.tax_amount AS inv_tax,
            inv.grand_total,
            inv.amount_paid,
            inv.status AS invoice_status,
            inv.issued_at
          FROM bookings b
          JOIN rooms r ON r.id = b.room_id
          JOIN properties p ON p.id = b.property_id
          LEFT JOIN room_units ru ON ru.id = b.room_unit_id
          LEFT JOIN invoices inv ON inv.booking_id = b.id
          WHERE UPPER(b.booking_ref) = ${String(bookingRef).trim().toUpperCase()}
          LIMIT 1
        `;

    const row = rows[0];
    if (!row) return jsonError("Invoice not found", 404);

    const isAuthorizedStaff =
      authUser &&
      isStaffRole(authUser.role) &&
      (authUser.role === "super_admin" || authUser.propertyId === Number(row.property_id));
    const isOwner =
      authUser &&
      (row.user_id === authUser.id ||
        row.guest_email.toLowerCase() === authUser.email.toLowerCase());
    const emailMatch = email && email === row.guest_email.toLowerCase();

    if (!isAuthorizedStaff && !isOwner && !emailMatch) {
      return jsonError("Forbidden: Login or matching guest email required", 403);
    }

    const folioItems = await db.sql`
      SELECT id, category, description, quantity, unit_price, total_amount, created_at
      FROM folio_items
      WHERE booking_id = ${row.id}
      ORDER BY created_at ASC
    `;

    const payments = await db.sql`
      SELECT id, amount, method, status, transaction_ref, paid_at
      FROM payments
      WHERE booking_id = ${row.id}
      ORDER BY created_at ASC
    `;

    const grandTotal = Number(row.grand_total ?? row.total_price);
    const amountPaid = Number(
      row.amount_paid ?? (row.payment_status === "paid" ? row.total_price : 0)
    );

    return jsonResponse({
      invoiceNumber: row.invoice_number || `INV-${row.booking_ref}`,
      status: row.invoice_status || row.payment_status,
      issuedAt: row.issued_at || row.created_at,
      property: {
        name: row.property_name,
        email: row.property_email,
        phone: row.property_phone || "",
        address: row.property_address || "",
        currency: row.property_currency || "USD",
        taxRate: Number(row.property_tax_rate ?? 0.12),
      },
      booking: {
        id: String(row.id),
        bookingRef: row.booking_ref,
        guestName: row.guest_name,
        guestEmail: row.guest_email,
        roomName: row.room_name,
        unitNumber: row.unit_number || null,
        checkIn: String(row.check_in).slice(0, 10),
        checkOut: String(row.check_out).slice(0, 10),
        status: row.status,
      },
      roomSubtotal: Number(row.room_subtotal ?? row.subtotal_amount ?? row.total_price),
      extrasSubtotal: Number(row.extras_subtotal ?? row.extras_total ?? 0),
      discountAmount: Number(row.inv_discount ?? row.discount_amount ?? 0),
      promoCode: row.promo_code || null,
      taxAmount: Number(row.inv_tax ?? row.tax_amount ?? 0),
      grandTotal,
      amountPaid,
      balanceDue: Math.max(0, Math.round((grandTotal - amountPaid) * 100) / 100),
      folioItems: folioItems.map((f: any) => ({
        id: String(f.id),
        category: f.category,
        description: f.description,
        quantity: Number(f.quantity),
        unitPrice: Number(f.unit_price),
        totalAmount: Number(f.total_amount),
        createdAt: f.created_at,
      })),
      payments: payments.map((p: any) => ({
        id: String(p.id),
        amount: Number(p.amount),
        method: p.method,
        status: p.status,
        transactionRef: p.transaction_ref,
        paidAt: p.paid_at,
      })),
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("GET /api/invoices error:", err);
    return jsonError("Failed to fetch invoice", 500);
  }
};

export const config: Config = {
  path: "/api/invoices",
};
