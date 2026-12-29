import crypto from "node:crypto";
import type { TxClient } from "./db.mts";
import { jsonError } from "./http.mts";
import { logAudit } from "./audit.mts";
import type { AuthUser } from "./auth.mts";
export { computeMidtransSignature, verifyMidtransSignature } from "./midtrans.mts";

export async function settleBookingPayment(
  tx: TxClient,
  params: {
    bookingId: number;
    method: string;
    gateway: "midtrans" | "internal" | "sandbox_auto";
    gatewayOrderId?: string | null;
    transactionRef?: string | null;
    idempotencyKey?: string | null;
    amountOverride?: number | null;
    rawPayload?: unknown;
    actor?: AuthUser | null;
    ipAddress?: string | null;
    notes?: string | null;
  }
) {
  const lockedRes = await tx.query(
    `SELECT * FROM bookings WHERE id = $1 FOR UPDATE`,
    [params.bookingId]
  );
  const b = lockedRes.rows[0];
  if (!b) throw jsonError("Booking not found", 404);
  if (b.status === "cancelled") {
    throw jsonError("Cannot settle payment for a cancelled booking", 409);
  }

  // Idempotency check by idempotency_key or gateway transactionRef
  if (params.idempotencyKey) {
    const dup = await tx.query(
      `SELECT * FROM payments WHERE idempotency_key = $1 LIMIT 1`,
      [params.idempotencyKey]
    );
    if (dup.rows.length > 0) {
      return {
        id: String(b.id),
        bookingRef: b.booking_ref,
        status: b.status,
        paymentStatus: b.payment_status,
        paymentMethod: b.payment_method,
        transactionRef: dup.rows[0].transaction_ref,
        paidAt: b.paid_at,
        idempotentReplay: true,
      };
    }
  }

  if (params.transactionRef) {
    const dupTx = await tx.query(
      `SELECT * FROM payments WHERE transaction_ref = $1 LIMIT 1`,
      [params.transactionRef]
    );
    if (dupTx.rows.length > 0) {
      return {
        id: String(b.id),
        bookingRef: b.booking_ref,
        status: b.status,
        paymentStatus: b.payment_status,
        paymentMethod: b.payment_method,
        transactionRef: dupTx.rows[0].transaction_ref,
        paidAt: b.paid_at,
        idempotentReplay: true,
      };
    }
  }

  // If this was an expired pending hold, verify the room unit is still free before confirming
  if (b.status === "pending" && b.expires_at && new Date(b.expires_at) < new Date()) {
    if (b.room_unit_id) {
      const conflict = await tx.query(
        `SELECT id FROM bookings
         WHERE property_id = $1
           AND room_unit_id = $2
           AND id != $3
           AND status != 'cancelled'
           AND (status != 'pending' OR expires_at IS NULL OR expires_at >= NOW())
           AND check_in < $4::date
           AND check_out > $5::date
         LIMIT 1`,
        [b.property_id, b.room_unit_id, b.id, b.check_out, b.check_in]
      );
      if (conflict.rows.length > 0) {
        throw jsonError(
          "Your 15-minute reservation hold expired and the room was booked by another guest.",
          409
        );
      }
    }
  }

  const invRes = await tx.query(
    `SELECT * FROM invoices WHERE booking_id = $1 FOR UPDATE`,
    [b.id]
  );
  const inv = invRes.rows[0];
  const amountPaidSoFar = inv
    ? Number(inv.amount_paid)
    : b.payment_status === "paid"
    ? Number(b.total_price)
    : 0;
  const balanceDue = Math.max(
    0,
    Math.round((Number(b.total_price) - amountPaidSoFar) * 100) / 100
  );

  if (balanceDue <= 0) {
    return {
      id: String(b.id),
      bookingRef: b.booking_ref,
      status: b.status,
      paymentStatus: b.payment_status,
      paymentMethod: b.payment_method,
      transactionRef: params.transactionRef || "ALREADY_PAID",
      paidAt: b.paid_at,
      idempotentReplay: true,
    };
  }

  const payAmount =
    params.amountOverride != null && params.amountOverride > 0
      ? Math.min(balanceDue, Math.round(params.amountOverride * 100) / 100)
      : balanceDue;

  const txRef =
    params.transactionRef ||
    `TXN-${Date.now().toString(36).toUpperCase()}-${crypto
      .randomBytes(3)
      .toString("hex")
      .toUpperCase()}`;

  await tx.query(
    `INSERT INTO payments (
      property_id, booking_id, amount, method, status, transaction_ref,
      gateway, gateway_order_id, raw_payload, idempotency_key, notes, processed_by_user_id
    ) VALUES ($1, $2, $3, $4, 'paid', $5, $6, $7, $8::jsonb, $9, $10, $11)`,
    [
      b.property_id,
      b.id,
      payAmount,
      params.method,
      txRef,
      params.gateway,
      params.gatewayOrderId || b.booking_ref,
      params.rawPayload ? JSON.stringify(params.rawPayload) : null,
      params.idempotencyKey || null,
      params.notes || null,
      params.actor?.id || null,
    ]
  );

  const nextPaid = Math.round((amountPaidSoFar + payAmount) * 100) / 100;
  const fullyPaid = nextPaid >= Number(b.total_price) - 0.01;

  if (inv) {
    await tx.query(
      `UPDATE invoices
       SET amount_paid = $1, status = $2, updated_at = NOW()
       WHERE id = $3`,
      [nextPaid, fullyPaid ? "paid" : "partially_paid", inv.id]
    );
  }

  const updRes = await tx.query(
    `UPDATE bookings
     SET
       payment_status = $1,
       payment_method = $2,
       payment_gateway = $3,
       paid_at = NOW(),
       expires_at = NULL,
       status = CASE WHEN status = 'pending' AND $1 = 'paid' THEN 'confirmed' ELSE status END
     WHERE id = $4
     RETURNING *`,
    [fullyPaid ? "paid" : "unpaid", params.method, params.gateway, b.id]
  );

  if (b.guest_profile_id) {
    const pointsEarned = Math.floor(payAmount);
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
      [payAmount, pointsEarned, b.guest_profile_id]
    );
  }

  await logAudit(
    {
      propertyId: Number(b.property_id),
      actor: params.actor,
      actorEmail: params.actor?.email ?? b.guest_email,
      action: "payment.captured",
      entityType: "booking",
      entityId: b.id,
      ipAddress: params.ipAddress,
      metadata: {
        amount: payAmount,
        method: params.method,
        gateway: params.gateway,
        txRef,
      },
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
}
