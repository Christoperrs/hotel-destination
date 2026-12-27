import crypto from "node:crypto";
import type { Config, Context } from "@netlify/functions";
import { db, withTransaction } from "./_lib/db.mts";
import { getAuthUser, requireAuth } from "./_lib/auth.mts";
import { resolveProperty } from "./_lib/tenant.mts";
import { logAudit } from "./_lib/audit.mts";
import { getClientIp, jsonError, jsonResponse, parseJsonBody } from "./_lib/http.mts";
import {
  isStaffRole,
  isValidBookingTransition,
  maskPhone,
  updateBookingSchema,
} from "./_lib/validation.mts";

function mapBooking(row: any, masked = false) {
  return {
    id: String(row.id),
    propertyId: Number(row.property_id),
    bookingRef: row.booking_ref,
    userId: row.user_id ? String(row.user_id) : null,
    roomId: String(row.room_id),
    roomUnitId: row.room_unit_id ? String(row.room_unit_id) : null,
    unitNumber: row.unit_number || null,
    roomName: row.room_name,
    roomType: row.room_type,
    roomImage: row.room_image,
    guestName: row.guest_name,
    guestEmail: row.guest_email,
    guestPhone: masked ? maskPhone(row.guest_phone) : row.guest_phone || "",
    checkIn: String(row.check_in).slice(0, 10),
    checkOut: String(row.check_out).slice(0, 10),
    adults: Number(row.adults),
    children: Number(row.children),
    specialRequests: masked ? "" : row.special_requests || "",
    promoCode: row.promo_code || null,
    subtotalAmount: Number(row.subtotal_amount || 0),
    discountAmount: Number(row.discount_amount || 0),
    taxAmount: Number(row.tax_amount || 0),
    extrasTotal: Number(row.extras_total || 0),
    totalPrice: Number(row.total_price),
    status: row.status,
    paymentStatus: row.payment_status,
    paymentMethod: row.payment_method,
    source: row.source || "direct",
    invoiceNumber: row.invoice_number || null,
    amountPaid: Number(row.amount_paid || 0),
    checkedInAt: row.checked_in_at || null,
    checkedOutAt: row.checked_out_at || null,
    paidAt: row.paid_at,
    createdAt: row.created_at,
  };
}

export default async (req: Request, context: Context) => {
  const param = context.params.id;
  if (!param) return jsonError("Booking ID is required", 400);
  const isNumeric = /^\d+$/.test(param);

  const findBooking = async (propertyId?: number) => {
    const rows = isNumeric
      ? await db.sql`
          SELECT
            b.*, r.name AS room_name, r.type AS room_type, r.images->>0 AS room_image,
            ru.unit_number, inv.invoice_number, inv.amount_paid
          FROM bookings b
          JOIN rooms r ON r.id = b.room_id
          LEFT JOIN room_units ru ON ru.id = b.room_unit_id
          LEFT JOIN invoices inv ON inv.booking_id = b.id
          WHERE b.id = ${Number(param)}
          LIMIT 1
        `
      : await db.sql`
          SELECT
            b.*, r.name AS room_name, r.type AS room_type, r.images->>0 AS room_image,
            ru.unit_number, inv.invoice_number, inv.amount_paid
          FROM bookings b
          JOIN rooms r ON r.id = b.room_id
          LEFT JOIN room_units ru ON ru.id = b.room_unit_id
          LEFT JOIN invoices inv ON inv.booking_id = b.id
          WHERE UPPER(b.booking_ref) = ${param.toUpperCase()}
          LIMIT 1
        `;
    const row = rows[0];
    if (row && propertyId && Number(row.property_id) !== propertyId) {
      return null;
    }
    return row;
  };

  if (req.method === "GET") {
    try {
      const authUser = await getAuthUser(req, context);
      const url = new URL(req.url);
      const queryEmail = (url.searchParams.get("email") || "").trim().toLowerCase();

      const booking = await findBooking();
      if (!booking) return jsonError("Booking not found", 404);

      const isAuthorizedStaff =
        authUser &&
        isStaffRole(authUser.role) &&
        (authUser.role === "super_admin" ||
          authUser.propertyId === Number(booking.property_id));

      const isOwner =
        authUser &&
        (booking.user_id === authUser.id ||
          booking.guest_email.toLowerCase() === authUser.email.toLowerCase());

      if (isNumeric) {
        if (!isAuthorizedStaff && !isOwner) {
          return jsonError("Forbidden", 403);
        }
        return jsonResponse(mapBooking(booking, false));
      }

      // Public booking_ref lookup requires matching email or authenticated owner/staff
      if (isAuthorizedStaff || isOwner) {
        return jsonResponse(mapBooking(booking, false));
      }

      if (!queryEmail || queryEmail !== booking.guest_email.toLowerCase()) {
        return jsonError(
          "Matching guest email is required to view this reservation",
          403
        );
      }

      return jsonResponse(mapBooking(booking, true));
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("GET /api/bookings/:id error:", err);
      return jsonError("Failed to fetch booking", 500);
    }
  }

  if (req.method === "PATCH") {
    try {
      const body = await parseJsonBody(req, updateBookingSchema);
      const authUser = await getAuthUser(req, context);
      const ipAddress = getClientIp(req, context);
      const idempotencyKey =
        req.headers.get("idempotency-key")?.trim().slice(0, 120) || null;

      const booking = await findBooking();
      if (!booking) return jsonError("Booking not found", 404);

      const isAuthorizedStaff =
        authUser &&
        isStaffRole(authUser.role) &&
        (authUser.role === "super_admin" ||
          authUser.propertyId === Number(booking.property_id));
      const isOwner =
        authUser &&
        (booking.user_id === authUser.id ||
          booking.guest_email.toLowerCase() === authUser.email.toLowerCase());
      const matchesGuestEmail =
        body.email &&
        body.email.toLowerCase() === booking.guest_email.toLowerCase();

      // 1. Capture payment (supports partial/folio balance payments & idempotency)
      if (body.action === "pay") {
        if (!isAuthorizedStaff && !isOwner && !matchesGuestEmail) {
          return jsonError("Forbidden: Verification email or login required to pay", 403);
        }

        const result = await withTransaction(async (tx) => {
          const lockedRes = await tx.query(
            `SELECT * FROM bookings WHERE id = $1 FOR UPDATE`,
            [booking.id]
          );
          const b = lockedRes.rows[0];
          if (!b) throw jsonError("Booking not found", 404);
          if (b.status === "cancelled") {
            throw jsonError("Cannot pay for a cancelled booking", 409);
          }

          if (idempotencyKey) {
            const dup = await tx.query(
              `SELECT * FROM payments WHERE idempotency_key = $1 LIMIT 1`,
              [idempotencyKey]
            );
            if (dup.rows.length > 0) {
              return {
                id: String(b.id),
                bookingRef: b.booking_ref,
                status: b.status,
                paymentStatus: b.payment_status,
                transactionRef: dup.rows[0].transaction_ref,
                idempotentReplay: true,
              };
            }
          }

          const invRes = await tx.query(
            `SELECT * FROM invoices WHERE booking_id = $1 FOR UPDATE`,
            [b.id]
          );
          const inv = invRes.rows[0];
          const amountPaidSoFar = inv ? Number(inv.amount_paid) : b.payment_status === "paid" ? Number(b.total_price) : 0;
          const balanceDue = Math.max(
            0,
            Math.round((Number(b.total_price) - amountPaidSoFar) * 100) / 100
          );

          if (balanceDue <= 0) {
            throw jsonError("This booking is already paid in full", 409);
          }

          const method = body.paymentMethod || "credit_card";
          const txRef = `TXN-${Date.now().toString(36).toUpperCase()}-${crypto
            .randomBytes(3)
            .toString("hex")
            .toUpperCase()}`;

          await tx.query(
            `INSERT INTO payments (
              property_id, booking_id, amount, method, status, transaction_ref,
              idempotency_key, notes, processed_by_user_id
            ) VALUES ($1, $2, $3, $4, 'paid', $5, $6, $7, $8)`,
            [
              b.property_id,
              b.id,
              balanceDue,
              method,
              txRef,
              idempotencyKey,
              body.notes || null,
              authUser?.id || null,
            ]
          );

          const nextPaid = Math.round((amountPaidSoFar + balanceDue) * 100) / 100;
          if (inv) {
            await tx.query(
              `UPDATE invoices
               SET amount_paid = $1, status = 'paid', updated_at = NOW()
               WHERE id = $2`,
              [nextPaid, inv.id]
            );
          }

          const updRes = await tx.query(
            `UPDATE bookings
             SET
               payment_status = 'paid',
               payment_method = $1,
               paid_at = NOW(),
               status = CASE WHEN status = 'pending' THEN 'confirmed' ELSE status END
             WHERE id = $2
             RETURNING *`,
            [method, b.id]
          );

          if (b.guest_profile_id) {
            const pointsEarned = Math.floor(balanceDue);
            await tx.query(
              `UPDATE guest_profiles
               SET
                 total_spent = total_spent + $1,
                 loyalty_points = loyalty_points + $2,
                 vip_tier = CASE
                   WHEN total_spent + $1 >= 10000 THEN 'platinum'
                   WHEN total_spent + $1 >= 5000 THEN 'gold'
                   WHEN total_spent + $1 >= 1500 THEN 'silver'
                   ELSE vip_tier
                 END,
                 updated_at = NOW()
               WHERE id = $3`,
              [balanceDue, pointsEarned, b.guest_profile_id]
            );
          }

          await logAudit(
            {
              propertyId: Number(b.property_id),
              actor: authUser,
              actorEmail: authUser?.email ?? b.guest_email,
              action: "payment.captured",
              entityType: "booking",
              entityId: b.id,
              ipAddress,
              metadata: { amount: balanceDue, method, txRef },
            },
            tx
          );

          return {
            id: String(updRes.rows[0].id),
            bookingRef: updRes.rows[0].booking_ref,
            status: updRes.rows[0].status,
            paymentStatus: updRes.rows[0].payment_status,
            paymentMethod: updRes.rows[0].payment_method,
            transactionRef: txRef,
            paidAt: updRes.rows[0].paid_at,
          };
        });

        return jsonResponse(result);
      }

      // 2. Refund payment (finance / manager / admin only)
      if (body.action === "refund") {
        const user = await requireAuth(req, context);
        if (
          !["super_admin", "property_admin", "admin", "manager", "accountant"].includes(user.role) ||
          (user.role !== "super_admin" && user.propertyId !== Number(booking.property_id))
        ) {
          return jsonError("Forbidden: Finance or Manager role required for refunds", 403);
        }

        const result = await withTransaction(async (tx) => {
          const lockedRes = await tx.query(
            `SELECT * FROM bookings WHERE id = $1 FOR UPDATE`,
            [booking.id]
          );
          const b = lockedRes.rows[0];
          if (b.payment_status !== "paid") {
            throw jsonError("Only paid bookings can be refunded", 409);
          }

          const txRef = `REF-${Date.now().toString(36).toUpperCase()}-${crypto
            .randomBytes(3)
            .toString("hex")
            .toUpperCase()}`;

          await tx.query(
            `INSERT INTO payments (property_id, booking_id, amount, method, status, transaction_ref, notes, processed_by_user_id)
             VALUES ($1, $2, $3, $4, 'refunded', $5, $6, $7)`,
            [
              b.property_id,
              b.id,
              Number(b.total_price),
              b.payment_method || "bank_transfer",
              txRef,
              body.notes || "Refund processed by staff",
              user.id,
            ]
          );

          await tx.query(
            `UPDATE invoices SET status = 'refunded', updated_at = NOW() WHERE booking_id = $1`,
            [b.id]
          );

          const updRes = await tx.query(
            `UPDATE bookings SET payment_status = 'refunded', status = 'cancelled' WHERE id = $1 RETURNING *`,
            [b.id]
          );

          await logAudit(
            {
              propertyId: Number(b.property_id),
              actor: user,
              action: "payment.refunded",
              entityType: "booking",
              entityId: b.id,
              ipAddress,
              metadata: { amount: Number(b.total_price), txRef },
            },
            tx
          );

          return {
            id: String(updRes.rows[0].id),
            bookingRef: updRes.rows[0].booking_ref,
            status: updRes.rows[0].status,
            paymentStatus: updRes.rows[0].payment_status,
            transactionRef: txRef,
          };
        });

        return jsonResponse(result);
      }

      // 3. Status transition / unit assignment
      const user = await requireAuth(req, context);
      const property = await resolveProperty(req, user);
      if (user.role !== "super_admin" && Number(booking.property_id) !== property.id) {
        return jsonError("Forbidden", 403);
      }

      const staffAllowed = ["super_admin", "property_admin", "admin", "manager", "receptionist"].includes(user.role);
      const ownerAllowed =
        booking.user_id === user.id ||
        booking.guest_email.toLowerCase() === user.email.toLowerCase();

      if (!staffAllowed && !ownerAllowed) {
        return jsonError("Forbidden", 403);
      }

      if (!staffAllowed && body.status && body.status !== "cancelled") {
        return jsonError("Guests may only cancel their own reservations", 403);
      }

      const nextStatus = body.status ?? booking.status;
      if (!isValidBookingTransition(booking.status, nextStatus)) {
        return jsonError(
          `Invalid status transition from '${booking.status}' to '${nextStatus}'`,
          409
        );
      }

      const updated = await withTransaction(async (tx) => {
        const nextUnitId =
          staffAllowed && body.roomUnitId !== undefined
            ? body.roomUnitId
            : booking.room_unit_id;

        if (nextStatus === "checked_in" && nextUnitId) {
          const unitRes = await tx.query(
            `SELECT id, unit_number, housekeeping_status FROM room_units WHERE id = $1 AND property_id = $2`,
            [nextUnitId, booking.property_id]
          );
          const unit = unitRes.rows[0];
          if (unit && unit.housekeeping_status === "out_of_order") {
            throw jsonError(`Unit ${unit.unit_number} is out of order`, 409);
          }
        }

        const updRes = await tx.query(
          `UPDATE bookings
           SET
             status = $1,
             room_unit_id = $2,
             checked_in_at = CASE WHEN $1 = 'checked_in' AND checked_in_at IS NULL THEN NOW() ELSE checked_in_at END,
             checked_out_at = CASE WHEN $1 = 'checked_out' AND checked_out_at IS NULL THEN NOW() ELSE checked_out_at END
           WHERE id = $3
           RETURNING *`,
          [nextStatus, nextUnitId, booking.id]
        );

        // Automated Front Desk → Housekeeping handoff on check-out
        if (booking.status !== "checked_out" && nextStatus === "checked_out") {
          if (nextUnitId) {
            await tx.query(
              `UPDATE room_units SET housekeeping_status = 'dirty', updated_at = NOW() WHERE id = $1`,
              [nextUnitId]
            );
            await tx.query(
              `INSERT INTO housekeeping_tasks (property_id, room_unit_id, booking_id, task_type, priority, status, notes)
               VALUES ($1, $2, $3, 'turnover', 'high', 'pending', $4)`,
              [
                booking.property_id,
                nextUnitId,
                booking.id,
                `Auto-generated checkout turnover for ${booking.booking_ref}`,
              ]
            );
          }
          if (booking.guest_profile_id) {
            await tx.query(
              `UPDATE guest_profiles SET total_stays = total_stays + 1, updated_at = NOW() WHERE id = $1`,
              [booking.guest_profile_id]
            );
          }
        }

        await logAudit(
          {
            propertyId: Number(booking.property_id),
            actor: user,
            action: "booking.status_changed",
            entityType: "booking",
            entityId: booking.id,
            ipAddress,
            metadata: { from: booking.status, to: nextStatus, roomUnitId: nextUnitId },
          },
          tx
        );

        return updRes.rows[0];
      });

      return jsonResponse({
        id: String(updated.id),
        bookingRef: updated.booking_ref,
        status: updated.status,
        paymentStatus: updated.payment_status,
        roomUnitId: updated.room_unit_id ? String(updated.room_unit_id) : null,
      });
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("PATCH /api/bookings/:id error:", err);
      return jsonError("Failed to update booking", 500);
    }
  }

  return jsonError("Method not allowed", 405);
};

export const config: Config = {
  path: "/api/bookings/:id",
};
