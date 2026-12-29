import type { Config, Context } from "@netlify/functions";
import { z } from "zod";
import { db } from "./_lib/db.mts";
import { getAuthUser } from "./_lib/auth.mts";
import { jsonError, jsonResponse, parseJsonBody } from "./_lib/http.mts";
import { isStaffRole } from "./_lib/validation.mts";

const createSessionSchema = z.object({
  bookingRef: z.string().trim().min(4).max(60),
  email: z.string().trim().email().max(255).optional(),
});

export default async (req: Request, context: Context) => {
  if (req.method !== "POST") {
    return jsonError("Method not allowed", 405);
  }

  try {
    const authUser = await getAuthUser(req, context);
    const body = await parseJsonBody(req, createSessionSchema);
    const ref = body.bookingRef.toUpperCase();

    const [booking] = await db.sql`
      SELECT
        b.*,
        r.name AS room_name,
        p.currency AS property_currency,
        p.name AS property_name,
        inv.amount_paid
      FROM bookings b
      JOIN rooms r ON r.id = b.room_id
      JOIN properties p ON p.id = b.property_id
      LEFT JOIN invoices inv ON inv.booking_id = b.id
      WHERE UPPER(b.booking_ref) = ${ref}
      LIMIT 1
    `;

    if (!booking) return jsonError("Booking not found", 404);
    if (booking.status === "cancelled") {
      return jsonError("Cannot pay for a cancelled reservation", 409);
    }

    const isAuthorizedStaff =
      authUser &&
      isStaffRole(authUser.role) &&
      (authUser.role === "super_admin" || authUser.propertyId === Number(booking.property_id));
    const isOwner =
      authUser &&
      (booking.user_id === authUser.id ||
        booking.guest_email.toLowerCase() === authUser.email.toLowerCase());
    const emailMatch =
      body.email && body.email.toLowerCase() === booking.guest_email.toLowerCase();

    if (!isAuthorizedStaff && !isOwner && !emailMatch) {
      return jsonError("Verification email or login required", 403);
    }

    if (
      booking.status === "pending" &&
      booking.expires_at &&
      new Date(booking.expires_at) < new Date()
    ) {
      return jsonError(
        "Reservation hold expired (15-minute limit). Please create a new booking.",
        409
      );
    }

    const amountPaid = Number(
      booking.amount_paid ?? (booking.payment_status === "paid" ? booking.total_price : 0)
    );
    const balanceDue = Math.max(
      0,
      Math.round((Number(booking.total_price) - amountPaid) * 100) / 100
    );

    if (balanceDue <= 0) {
      return jsonResponse({
        mode: "already_paid",
        bookingRef: booking.booking_ref,
        amountDue: 0,
      });
    }

    const midtransServerKey =
      Netlify.env.get("MIDTRANS_SERVER_KEY") || process.env.MIDTRANS_SERVER_KEY;
    const midtransClientKey =
      Netlify.env.get("MIDTRANS_CLIENT_KEY") || process.env.MIDTRANS_CLIENT_KEY || "";
    const isProd =
      (Netlify.env.get("MIDTRANS_IS_PRODUCTION") || process.env.MIDTRANS_IS_PRODUCTION) === "true";

    if (midtransServerKey) {
      // Reuse existing Snap token if already generated for the same balance
      if (booking.snap_token && booking.payment_url) {
        return jsonResponse({
          mode: "midtrans",
          snapToken: booking.snap_token,
          redirectUrl: booking.payment_url,
          clientKey: midtransClientKey,
          isProduction: isProd,
          amountDue: balanceDue,
          currency: booking.property_currency || "USD",
          expiresAt: booking.expires_at,
        });
      }

      const snapEndpoint = isProd
        ? "https://app.midtrans.com/snap/v1/transactions"
        : "https://app.sandbox.midtrans.com/snap/v1/transactions";

      const grossAmount =
        booking.property_currency === "IDR"
          ? Math.round(balanceDue)
          : Math.round(balanceDue * 100) / 100;

      const orderId = `${booking.booking_ref}-${Date.now().toString(36).toUpperCase()}`;
      const authBasic = Buffer.from(`${midtransServerKey}:`).toString("base64");

      const midtransRes = await fetch(snapEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Basic ${authBasic}`,
        },
        body: JSON.stringify({
          transaction_details: {
            order_id: orderId,
            gross_amount: grossAmount,
          },
          item_details: [
            {
              id: `ROOM-${booking.room_id}`,
              price: grossAmount,
              quantity: 1,
              name: `${booking.room_name} (${booking.booking_ref})`.slice(0, 50),
            },
          ],
          customer_details: {
            first_name: booking.guest_name,
            email: booking.guest_email,
            phone: booking.guest_phone || undefined,
          },
          expiry: {
            unit: "minutes",
            duration: 15,
          },
        }),
      });

      const snapData = await midtransRes.json().catch(() => ({}));
      if (!midtransRes.ok || !snapData.token) {
        console.error("Midtrans Snap error:", snapData);
        return jsonError(
          snapData?.error_messages?.[0] || "Failed to initialize Midtrans payment",
          502
        );
      }

      await db.sql`
        UPDATE bookings
        SET
          payment_gateway = 'midtrans',
          snap_token = ${snapData.token},
          payment_url = ${snapData.redirect_url}
        WHERE id = ${booking.id}
      `;

      return jsonResponse({
        mode: "midtrans",
        snapToken: snapData.token,
        redirectUrl: snapData.redirect_url,
        clientKey: midtransClientKey,
        isProduction: isProd,
        orderId,
        amountDue: balanceDue,
        currency: booking.property_currency || "USD",
        expiresAt: booking.expires_at,
      });
    }

    // Automatic sandbox mode when MIDTRANS_SERVER_KEY is not yet configured
    return jsonResponse({
      mode: "sandbox_auto",
      bookingRef: booking.booking_ref,
      amountDue: balanceDue,
      currency: booking.property_currency || "USD",
      expiresAt: booking.expires_at,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("POST /api/payments/create-session error:", err);
    return jsonError("Failed to create payment session", 500);
  }
};

export const config: Config = {
  path: "/api/payments/create-session",
  rateLimit: {
    action: "rate_limit",
    aggregateBy: "ip",
    windowSize: 60,
    windowLimit: 20,
  },
};
