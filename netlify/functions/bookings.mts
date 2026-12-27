import type { Config } from "@netlify/functions";
import { getDatabase } from "@netlify/database";
import { getAuthUser, requireAuth, jsonError } from "./_lib/auth.mts";
import { calculateBookingPrice, generateBookingRef } from "./_lib/pricing.mts";

const db = getDatabase();

function mapBooking(row: any) {
  return {
    id: String(row.id),
    bookingRef: row.booking_ref,
    userId: row.user_id ? String(row.user_id) : null,
    roomId: String(row.room_id),
    roomName: row.room_name || undefined,
    roomType: row.room_type || undefined,
    roomImage: row.room_image || undefined,
    guestName: row.guest_name,
    guestEmail: row.guest_email,
    guestPhone: row.guest_phone || "",
    checkIn: row.check_in,
    checkOut: row.check_out,
    adults: Number(row.adults),
    children: Number(row.children),
    specialRequests: row.special_requests || "",
    totalPrice: Number(row.total_price),
    status: row.status,
    paymentStatus: row.payment_status,
    paymentMethod: row.payment_method || null,
    paidAt: row.paid_at || null,
    createdAt: row.created_at,
  };
}

export default async (req: Request) => {
  if (req.method === "GET") {
    try {
      const user = requireAuth(req);
      const rows =
        user.role === "admin"
          ? await db.sql`
              SELECT b.*, r.name AS room_name, r.type AS room_type, r.images->>0 AS room_image
              FROM bookings b
              JOIN rooms r ON r.id = b.room_id
              ORDER BY b.created_at DESC
            `
          : await db.sql`
              SELECT b.*, r.name AS room_name, r.type AS room_type, r.images->>0 AS room_image
              FROM bookings b
              JOIN rooms r ON r.id = b.room_id
              WHERE b.user_id = ${user.id} OR LOWER(b.guest_email) = ${user.email.toLowerCase()}
              ORDER BY b.created_at DESC
            `;

      return Response.json(rows.map(mapBooking));
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("GET /api/bookings error:", err);
      return jsonError("Failed to fetch bookings", 500);
    }
  }

  if (req.method === "POST") {
    try {
      const authUser = getAuthUser(req);
      const body = await req.json();

      const roomId = Number(body.roomId);
      const guestName = String(body.guestName || "").trim();
      const guestEmail = String(body.guestEmail || "").trim().toLowerCase();
      const guestPhone = body.guestPhone ? String(body.guestPhone).trim() : "";
      const checkIn = String(body.checkIn || "").trim();
      const checkOut = String(body.checkOut || "").trim();
      const adults = Number(body.adults || 1);
      const children = Number(body.children || 0);
      const specialRequests = body.specialRequests ? String(body.specialRequests).trim() : "";

      if (!roomId || !guestName || !guestEmail || !checkIn || !checkOut) {
        return jsonError("Missing required booking fields", 400);
      }

      if (new Date(checkOut) <= new Date(checkIn)) {
        return jsonError("Check-out date must be after check-in date", 400);
      }

      const [room] = await db.sql`
        SELECT id, name, price, capacity, available, weekend_price_multiplier
        FROM rooms
        WHERE id = ${roomId}
        LIMIT 1
      `;

      if (!room) {
        return jsonError("Selected room not found", 404);
      }

      if (!room.available) {
        return jsonError("Selected room is currently unavailable", 409);
      }

      if (adults + children > Number(room.capacity)) {
        return jsonError(
          `Guest count exceeds room capacity (${room.capacity})`,
          400
        );
      }

      const overlap = await db.sql`
        SELECT id FROM bookings
        WHERE room_id = ${roomId}
          AND status != 'cancelled'
          AND check_in < ${checkOut}::date
          AND check_out > ${checkIn}::date
        LIMIT 1
      `;

      if (overlap.length > 0) {
        return jsonError(
          "This room is already booked for the selected dates",
          409
        );
      }

      const pricing = calculateBookingPrice({
        basePrice: Number(room.price),
        weekendMultiplier: Number(room.weekend_price_multiplier),
        checkIn,
        checkOut,
      });

      let promoCode: string | null = null;
      let discountAmount = 0;

      if (body.promoCode) {
        const code = String(body.promoCode).trim().toUpperCase();
        const [promo] = await db.sql`
          SELECT * FROM promo_codes
          WHERE UPPER(code) = ${code}
            AND active = TRUE
            AND valid_from <= CURRENT_DATE
            AND valid_until >= CURRENT_DATE
          LIMIT 1
        `;
        if (!promo) {
          return jsonError("Invalid or expired promo code", 400);
        }
        if (pricing.nights < Number(promo.min_nights)) {
          return jsonError(
            `Promo ${code} requires at least ${promo.min_nights} night(s)`,
            400
          );
        }
        promoCode = promo.code;
        discountAmount =
          promo.discount_type === "percent"
            ? Math.round(pricing.subtotal * (Number(promo.discount_value) / 100) * 100) / 100
            : Math.min(pricing.subtotal, Number(promo.discount_value));
      }

      const discountedSubtotal = Math.max(0, pricing.subtotal - discountAmount);
      const discountedTax = Math.round(discountedSubtotal * 0.12 * 100) / 100;
      const finalTotal = Math.round((discountedSubtotal + discountedTax) * 100) / 100;

      const bookingRef = generateBookingRef();
      const status =
        authUser?.role === "admin" && body.status ? body.status : "pending";

      const [created] = await db.sql`
        INSERT INTO bookings (
          booking_ref, user_id, room_id, guest_name, guest_email, guest_phone,
          check_in, check_out, adults, children, special_requests,
          promo_code, discount_amount, total_price, status, payment_status
        )
        VALUES (
          ${bookingRef},
          ${authUser ? authUser.id : null},
          ${roomId},
          ${guestName},
          ${guestEmail},
          ${guestPhone},
          ${checkIn}::date,
          ${checkOut}::date,
          ${adults},
          ${children},
          ${specialRequests},
          ${promoCode},
          ${discountAmount},
          ${finalTotal},
          ${status},
          'unpaid'
        )
        RETURNING *
      `;

      return Response.json(
        {
          ...mapBooking(created),
          roomName: room.name,
          pricing,
        },
        { status: 201 }
      );
    } catch (err) {
      console.error("POST /api/bookings error:", err);
      return jsonError("Failed to create booking", 500);
    }
  }

  return jsonError("Method not allowed", 405);
};

export const config: Config = {
  path: "/api/bookings",
};
