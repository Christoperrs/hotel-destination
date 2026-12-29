import type { Config } from "@netlify/functions";
import { withTransaction } from "./_lib/db.mts";
import { logAudit } from "./_lib/audit.mts";

export default async (req: Request) => {
  try {
    const body = await req.json().catch(() => ({}));

    const cancelledCount = await withTransaction(async (tx) => {
      const expiredRes = await tx.query(
        `SELECT id, property_id, booking_ref, promo_code, guest_email
         FROM bookings
         WHERE status = 'pending'
           AND payment_status = 'unpaid'
           AND expires_at IS NOT NULL
           AND expires_at < NOW()
         FOR UPDATE SKIP LOCKED`
      );

      for (const b of expiredRes.rows) {
        await tx.query(
          `UPDATE bookings
           SET status = 'cancelled', cancellation_reason = 'payment_expired'
           WHERE id = $1`,
          [b.id]
        );

        if (b.promo_code) {
          await tx.query(
            `UPDATE promo_codes
             SET times_used = GREATEST(0, times_used - 1)
             WHERE property_id = $1 AND UPPER(code) = $2`,
            [b.property_id, String(b.promo_code).toUpperCase()]
          );
        }

        await logAudit(
          {
            propertyId: Number(b.property_id),
            actorEmail: b.guest_email,
            actorRole: "system",
            action: "booking.expired_auto_cancelled",
            entityType: "booking",
            entityId: b.id,
            metadata: { bookingRef: b.booking_ref, nextRun: body?.next_run || null },
          },
          tx
        );
      }

      return expiredRes.rows.length;
    });

    console.log(`cleanup-expired-bookings: cancelled ${cancelledCount} expired holds`);
  } catch (err) {
    console.error("cleanup-expired-bookings error:", err);
  }
};

export const config: Config = {
  schedule: "*/15 * * * *",
};
