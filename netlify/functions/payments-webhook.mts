import type { Config, Context } from "@netlify/functions";
import { db, withTransaction } from "./_lib/db.mts";
import { getAuthUser } from "./_lib/auth.mts";
import { logAudit } from "./_lib/audit.mts";
import { getClientIp, jsonError, jsonResponse } from "./_lib/http.mts";
import { settleBookingPayment, verifyMidtransSignature } from "./_lib/payments.mts";
import { isStaffRole } from "./_lib/validation.mts";

function extractBookingRefFromOrderId(orderId: string): string {
  // Format can be LX-YYYYMMDD-XXXXXXXX or LX-YYYYMMDD-XXXXXXXX-<suffix>
  const parts = orderId.split("-");
  if (parts.length >= 3 && parts[0] === "LX") {
    return `${parts[0]}-${parts[1]}-${parts[2]}`;
  }
  return orderId;
}

export default async (req: Request, context: Context) => {
  if (req.method !== "POST") {
    return jsonError("Method not allowed", 405);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const ipAddress = getClientIp(req, context);
    const midtransServerKey =
      Netlify.env.get("MIDTRANS_SERVER_KEY") || process.env.MIDTRANS_SERVER_KEY;

    // 1. Midtrans Server-to-Server Webhook Notification
    if (body.order_id && body.transaction_status && body.signature_key) {
      if (!midtransServerKey) {
        return jsonError("Midtrans server key is not configured", 503);
      }

      const validSig = verifyMidtransSignature({
        orderId: String(body.order_id),
        statusCode: String(body.status_code || ""),
        grossAmount: String(body.gross_amount || ""),
        serverKey: midtransServerKey,
        signatureKey: String(body.signature_key),
      });

      if (!validSig) {
        return jsonError("Invalid webhook signature", 403);
      }

      const bookingRef = extractBookingRefFromOrderId(String(body.order_id));
      const txStatus = String(body.transaction_status);
      const fraudStatus = String(body.fraud_status || "accept");
      const txId = String(body.transaction_id || body.order_id);
      const method = String(body.payment_type || "midtrans");

      const [booking] = await db.sql`
        SELECT id, property_id, guest_email, promo_code, status
        FROM bookings
        WHERE UPPER(booking_ref) = ${bookingRef.toUpperCase()}
        LIMIT 1
      `;
      if (!booking) return jsonError("Booking not found", 404);

      if (
        (txStatus === "capture" && fraudStatus === "accept") ||
        txStatus === "settlement"
      ) {
        const res = await withTransaction((tx) =>
          settleBookingPayment(tx, {
            bookingId: Number(booking.id),
            method,
            gateway: "midtrans",
            gatewayOrderId: String(body.order_id),
            transactionRef: txId,
            amountOverride: Number(body.gross_amount || 0),
            rawPayload: body,
            ipAddress,
            notes: `Midtrans webhook (${txStatus})`,
          })
        );
        return jsonResponse({ received: true, ...res });
      }

      if (txStatus === "deny" || txStatus === "cancel" || txStatus === "expire") {
        await withTransaction(async (tx) => {
          const locked = await tx.query(
            `SELECT id, status, promo_code FROM bookings WHERE id = $1 FOR UPDATE`,
            [booking.id]
          );
          const b = locked.rows[0];
          if (b && b.status === "pending") {
            await tx.query(
              `UPDATE bookings
               SET status = 'cancelled', cancellation_reason = $1
               WHERE id = $2`,
              [`payment_gateway_${txStatus}`, b.id]
            );
            if (b.promo_code) {
              await tx.query(
                `UPDATE promo_codes
                 SET times_used = GREATEST(0, times_used - 1)
                 WHERE property_id = $1 AND UPPER(code) = $2`,
                [booking.property_id, b.promo_code.toUpperCase()]
              );
            }
            await logAudit(
              {
                propertyId: Number(booking.property_id),
                actorEmail: booking.guest_email,
                action: "payment.gateway_cancelled",
                entityType: "booking",
                entityId: b.id,
                ipAddress,
                metadata: { txStatus, orderId: body.order_id },
              },
              tx
            );
          }
        });
        return jsonResponse({ received: true, status: "cancelled" });
      }

      return jsonResponse({ received: true, status: txStatus });
    }

    // 2. Sandbox Automatic Payment Settlement (only when MIDTRANS_SERVER_KEY is not configured)
    if (body.mode === "sandbox_auto" && body.bookingRef) {
      if (midtransServerKey && Netlify.env.get("CONTEXT") === "production") {
        return jsonError("Sandbox auto-pay is disabled when live gateway is configured", 403);
      }

      const authUser = await getAuthUser(req, context);
      const ref = String(body.bookingRef).trim().toUpperCase();
      const [booking] = await db.sql`
        SELECT id, property_id, user_id, guest_email FROM bookings
        WHERE UPPER(booking_ref) = ${ref} LIMIT 1
      `;
      if (!booking) return jsonError("Booking not found", 404);

      const isAuthorizedStaff =
        authUser &&
        isStaffRole(authUser.role) &&
        (authUser.role === "super_admin" || authUser.propertyId === Number(booking.property_id));
      const isOwner =
        authUser &&
        (booking.user_id === authUser.id ||
          booking.guest_email.toLowerCase() === authUser.email.toLowerCase());
      const emailMatch =
        body.email &&
        String(body.email).trim().toLowerCase() === booking.guest_email.toLowerCase();

      if (!isAuthorizedStaff && !isOwner && !emailMatch) {
        return jsonError("Forbidden: Verification email or login required", 403);
      }

      const idempotencyKey =
        req.headers.get("idempotency-key")?.trim().slice(0, 120) || null;
      const method = String(body.paymentMethod || "qris");

      const res = await withTransaction((tx) =>
        settleBookingPayment(tx, {
          bookingId: Number(booking.id),
          method,
          gateway: "sandbox_auto",
          gatewayOrderId: ref,
          idempotencyKey,
          rawPayload: { simulatedWebhook: true, method },
          actor: authUser,
          ipAddress,
          notes: "Automatic instant payment settlement",
        })
      );

      return jsonResponse({ received: true, ...res });
    }

    return jsonError("Invalid payment webhook payload", 400);
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("POST /api/payments/webhook error:", err);
    return jsonError("Webhook processing failed", 500);
  }
};

export const config: Config = {
  path: "/api/payments/webhook",
};
