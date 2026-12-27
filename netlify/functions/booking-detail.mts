import type { Config, Context } from "@netlify/functions";
import { getDatabase } from "@netlify/database";
import { getAuthUser, requireAuth, jsonError } from "./_lib/auth.mts";

const db = getDatabase();

export default async (req: Request, context: Context) => {
  const param = context.params.id;
  if (!param) {
    return jsonError("Booking ID is required", 400);
  }

  const isNumeric = /^\d+$/.test(param);

  const findBooking = async () => {
    const rows = isNumeric
      ? await db.sql`
          SELECT b.*, r.name AS room_name, r.type AS room_type, r.images->>0 AS room_image
          FROM bookings b
          JOIN rooms r ON r.id = b.room_id
          WHERE b.id = ${Number(param)}
          LIMIT 1
        `
      : await db.sql`
          SELECT b.*, r.name AS room_name, r.type AS room_type, r.images->>0 AS room_image
          FROM bookings b
          JOIN rooms r ON r.id = b.room_id
          WHERE b.booking_ref = ${param}
          LIMIT 1
        `;
    return rows[0];
  };

  if (req.method === "GET") {
    try {
      const booking = await findBooking();
      if (!booking) return jsonError("Booking not found", 404);

      const authUser = getAuthUser(req);
      if (isNumeric) {
        if (
          !authUser ||
          (authUser.role !== "admin" &&
            booking.user_id !== authUser.id &&
            booking.guest_email.toLowerCase() !== authUser.email.toLowerCase())
        ) {
          return jsonError("Forbidden", 403);
        }
      }

      return Response.json({
        id: String(booking.id),
        bookingRef: booking.booking_ref,
        userId: booking.user_id ? String(booking.user_id) : null,
        roomId: String(booking.room_id),
        roomName: booking.room_name,
        roomType: booking.room_type,
        roomImage: booking.room_image,
        guestName: booking.guest_name,
        guestEmail: booking.guest_email,
        guestPhone: booking.guest_phone || "",
        checkIn: booking.check_in,
        checkOut: booking.check_out,
        adults: Number(booking.adults),
        children: Number(booking.children),
        specialRequests: booking.special_requests || "",
        totalPrice: Number(booking.total_price),
        status: booking.status,
        paymentStatus: booking.payment_status,
        paymentMethod: booking.payment_method,
        paidAt: booking.paid_at,
        createdAt: booking.created_at,
      });
    } catch (err) {
      console.error("GET /api/bookings/:id error:", err);
      return jsonError("Failed to fetch booking", 500);
    }
  }

  if (req.method === "PATCH") {
    try {
      const booking = await findBooking();
      if (!booking) return jsonError("Booking not found", 404);

      const body = await req.json();
      const authUser = getAuthUser(req);

      // Guest checkout payment completion (by bookingRef or authenticated owner)
      if (body.action === "pay") {
        const paymentMethod = String(body.paymentMethod || "credit_card");
        const txRef = `TXN-${Date.now().toString(36).toUpperCase()}-${Math.random()
          .toString(36)
          .substring(2, 6)
          .toUpperCase()}`;

        await db.sql`
          INSERT INTO payments (booking_id, amount, method, status, transaction_ref)
          VALUES (${booking.id}, ${Number(booking.total_price)}, ${paymentMethod}, 'paid', ${txRef})
        `;

        const [updated] = await db.sql`
          UPDATE bookings
          SET
            payment_status = 'paid',
            payment_method = ${paymentMethod},
            paid_at = NOW(),
            status = CASE WHEN status = 'pending' THEN 'confirmed' ELSE status END
          WHERE id = ${booking.id}
          RETURNING *
        `;
        return Response.json({
          id: String(updated.id),
          bookingRef: updated.booking_ref,
          status: updated.status,
          paymentStatus: updated.payment_status,
          paymentMethod: updated.payment_method,
          transactionRef: txRef,
          paidAt: updated.paid_at,
        });
      }

      // Status updates require auth (owner can cancel, admin can set any status)
      const user = requireAuth(req);
      const isOwner =
        booking.user_id === user.id ||
        booking.guest_email.toLowerCase() === user.email.toLowerCase();

      if (user.role !== "admin" && !isOwner) {
        return jsonError("Forbidden", 403);
      }

      if (user.role !== "admin" && body.status && body.status !== "cancelled") {
        return jsonError("Guests can only cancel their own bookings", 403);
      }

      const [updated] = await db.sql`
        UPDATE bookings
        SET
          status = ${body.status ?? booking.status},
          payment_status = ${
            user.role === "admin"
              ? body.paymentStatus ?? booking.payment_status
              : booking.payment_status
          }
        WHERE id = ${booking.id}
        RETURNING *
      `;

      return Response.json({
        id: String(updated.id),
        bookingRef: updated.booking_ref,
        status: updated.status,
        paymentStatus: updated.payment_status,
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
