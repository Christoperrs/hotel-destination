import type { Config, Context } from "@netlify/functions";
import { db, withTransaction } from "./_lib/db.mts";
import { getAuthUser, requireAuth } from "./_lib/auth.mts";
import { resolveProperty } from "./_lib/tenant.mts";
import { logAudit } from "./_lib/audit.mts";
import {
  getClientIp,
  jsonError,
  jsonResponse,
  parseJsonBody,
  parsePagination,
} from "./_lib/http.mts";
import {
  calculateBookingPrice,
  generateBookingRef,
  generateInvoiceNumber,
} from "./_lib/pricing.mts";
import { createBookingSchema, isStaffRole } from "./_lib/validation.mts";

function mapBooking(row: any) {
  return {
    id: String(row.id),
    propertyId: Number(row.property_id),
    bookingRef: row.booking_ref,
    userId: row.user_id ? String(row.user_id) : null,
    roomId: String(row.room_id),
    roomUnitId: row.room_unit_id ? String(row.room_unit_id) : null,
    unitNumber: row.unit_number || null,
    guestProfileId: row.guest_profile_id ? String(row.guest_profile_id) : null,
    roomName: row.room_name || undefined,
    roomType: row.room_type || undefined,
    roomImage: row.room_image || undefined,
    guestName: row.guest_name,
    guestEmail: row.guest_email,
    guestPhone: row.guest_phone || "",
    checkIn: String(row.check_in).slice(0, 10),
    checkOut: String(row.check_out).slice(0, 10),
    adults: Number(row.adults),
    children: Number(row.children),
    specialRequests: row.special_requests || "",
    promoCode: row.promo_code || null,
    subtotalAmount: Number(row.subtotal_amount || 0),
    discountAmount: Number(row.discount_amount || 0),
    taxAmount: Number(row.tax_amount || 0),
    extrasTotal: Number(row.extras_total || 0),
    totalPrice: Number(row.total_price),
    status: row.status,
    paymentStatus: row.payment_status,
    paymentMethod: row.payment_method || null,
    source: row.source || "direct",
    checkedInAt: row.checked_in_at || null,
    checkedOutAt: row.checked_out_at || null,
    expiresAt: row.expires_at || null,
    paymentGateway: row.payment_gateway || null,
    paidAt: row.paid_at || null,
    createdAt: row.created_at,
  };
}

export default async (req: Request, context: Context) => {
  if (req.method === "GET") {
    try {
      const user = await requireAuth(req, context);
      const property = await resolveProperty(req, user);
      const url = new URL(req.url);
      const { page, limit, offset } = parsePagination(url, 25, 100);
      const status = url.searchParams.get("status") || "";
      const search = (url.searchParams.get("search") || "").trim().toLowerCase();
      const filter = url.searchParams.get("filter") || ""; // arrivals | in_house | departures

      const staff = isStaffRole(user.role);
      const params: unknown[] = [property.id];
      const conditions: string[] = [`b.property_id = $1`];

      if (!staff) {
        params.push(user.id, user.email.toLowerCase());
        conditions.push(`(b.user_id = $${params.length - 1} OR LOWER(b.guest_email) = $${params.length})`);
      }

      if (status && status !== "all") {
        params.push(status);
        conditions.push(`b.status = $${params.length}`);
      }

      if (filter === "arrivals") {
        conditions.push(`b.check_in = CURRENT_DATE AND b.status IN ('pending', 'confirmed')`);
      } else if (filter === "in_house") {
        conditions.push(`b.status = 'checked_in'`);
      } else if (filter === "departures") {
        conditions.push(`b.check_out = CURRENT_DATE AND b.status = 'checked_in'`);
      }

      if (search) {
        params.push(`%${search}%`);
        conditions.push(
          `(LOWER(b.guest_name) LIKE $${params.length} OR LOWER(b.booking_ref) LIKE $${params.length} OR LOWER(b.guest_email) LIKE $${params.length} OR LOWER(r.name) LIKE $${params.length})`
        );
      }

      const whereClause = conditions.join(" AND ");
      const client = await db.pool.connect();
      try {
        const countRes = await (client as any).query(
          `SELECT COUNT(*)::int AS total
           FROM bookings b
           JOIN rooms r ON r.id = b.room_id
           WHERE ${whereClause}`,
          params
        );
        const total = Number(countRes.rows[0]?.total || 0);

        const dataParams = [...params, limit, offset];
        const rowsRes = await (client as any).query(
          `SELECT
            b.*,
            r.name AS room_name,
            r.type AS room_type,
            r.images->>0 AS room_image,
            ru.unit_number
           FROM bookings b
           JOIN rooms r ON r.id = b.room_id
           LEFT JOIN room_units ru ON ru.id = b.room_unit_id
           WHERE ${whereClause}
           ORDER BY b.created_at DESC
           LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
          dataParams
        );

        return jsonResponse({
          items: rowsRes.rows.map(mapBooking),
          total,
          page,
          limit,
        });
      } finally {
        client.release();
      }
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("GET /api/bookings error:", err);
      return jsonError("Failed to fetch bookings", 500);
    }
  }

  if (req.method === "POST") {
    try {
      const authUser = await getAuthUser(req, context);
      const property = await resolveProperty(req, authUser);
      const body = await parseJsonBody(req, createBookingSchema);
      const ipAddress = getClientIp(req, context);
      const staff = isStaffRole(authUser?.role);
      const idempotencyKey =
        req.headers.get("idempotency-key")?.trim().slice(0, 120) || null;

      if (idempotencyKey) {
        const existingIdem = await db.sql`
          SELECT b.*, r.name AS room_name, ru.unit_number
          FROM bookings b
          JOIN rooms r ON r.id = b.room_id
          LEFT JOIN room_units ru ON ru.id = b.room_unit_id
          WHERE b.property_id = ${property.id} AND b.idempotency_key = ${idempotencyKey}
          LIMIT 1
        `;
        if (existingIdem.length > 0) {
          return jsonResponse(mapBooking(existingIdem[0]), 200);
        }
      }

      const result = await withTransaction(async (tx) => {
        if (!staff) {
          const todayIso = new Date().toISOString().slice(0, 10);
          if (body.checkIn < todayIso) {
            throw jsonError("Check-in date cannot be in the past", 400);
          }
        }

        // Serialize concurrent allocations for the same (property, room) pair cleanly
        await tx.query(`SELECT pg_advisory_xact_lock($1, $2)`, [property.id, body.roomId]);

        const roomRes = await tx.query(
          `SELECT id, name, price, capacity, available, weekend_price_multiplier
           FROM rooms
           WHERE id = $1 AND property_id = $2
           LIMIT 1`,
          [body.roomId, property.id]
        );
        const room = roomRes.rows[0];
        if (!room) throw jsonError("Selected room not found", 404);
        if (!room.available) throw jsonError("Selected room is currently unavailable", 409);

        if (body.adults + body.children > Number(room.capacity)) {
          throw jsonError(`Guest count exceeds room capacity (${room.capacity})`, 400);
        }

        // Lock eligible physical room units to eliminate race conditions / double booking
        const unitsRes = await tx.query(
          `SELECT id, unit_number, housekeeping_status
           FROM room_units
           WHERE property_id = $1 AND room_id = $2 AND housekeeping_status != 'out_of_order'
           ORDER BY id ASC
           FOR UPDATE`,
          [property.id, body.roomId]
        );

        let assignedUnitId: number | null = null;
        let assignedUnitNumber: string | null = null;

        if (unitsRes.rows.length > 0) {
          const busyRes = await tx.query(
            `SELECT DISTINCT room_unit_id
             FROM bookings
             WHERE property_id = $1
               AND room_id = $2
               AND room_unit_id IS NOT NULL
               AND status != 'cancelled'
               AND (status != 'pending' OR expires_at IS NULL OR expires_at >= NOW())
               AND check_in < $3::date
               AND check_out > $4::date`,
            [property.id, body.roomId, body.checkOut, body.checkIn]
          );
          const busySet = new Set<number>(
            busyRes.rows.map((row: any) => Number(row.room_unit_id))
          );

          if (body.roomUnitId) {
            const requested = unitsRes.rows.find(
              (u: any) => Number(u.id) === body.roomUnitId
            );
            if (!requested) {
              throw jsonError("Requested room unit is not available for this room type", 400);
            }
            if (busySet.has(Number(requested.id))) {
              throw jsonError(
                `Unit ${requested.unit_number} is already booked for the selected dates`,
                409
              );
            }
            assignedUnitId = Number(requested.id);
            assignedUnitNumber = requested.unit_number;
          } else {
            const freeUnit = unitsRes.rows.find(
              (u: any) => !busySet.has(Number(u.id))
            );
            if (!freeUnit) {
              throw jsonError(
                "No available units remain for the selected dates",
                409
              );
            }
            assignedUnitId = Number(freeUnit.id);
            assignedUnitNumber = freeUnit.unit_number;
          }
        } else {
          // Fallback lock if room type has no room_units configured
          await tx.query(`SELECT id FROM rooms WHERE id = $1 FOR UPDATE`, [body.roomId]);
          const overlap = await tx.query(
            `SELECT id FROM bookings
             WHERE property_id = $1 AND room_id = $2 AND status != 'cancelled'
               AND (status != 'pending' OR expires_at IS NULL OR expires_at >= NOW())
               AND check_in < $3::date AND check_out > $4::date
             LIMIT 1`,
            [property.id, body.roomId, body.checkOut, body.checkIn]
          );
          if (overlap.rows.length > 0) {
            throw jsonError("This room is already booked for the selected dates", 409);
          }
        }

        // Load active dynamic seasonal rate rules
        const rateRulesRes = await tx.query(
          `SELECT id, room_id, name, start_date, end_date, multiplier, priority
           FROM rate_rules
           WHERE property_id = $1 AND active = TRUE
             AND (room_id IS NULL OR room_id = $2)
             AND start_date <= $3::date AND end_date >= $4::date`,
          [property.id, body.roomId, body.checkOut, body.checkIn]
        );

        let promoInput: { code: string; discountType: "percent" | "fixed"; discountValue: number } | null = null;
        let promoId: number | null = null;

        if (body.promoCode) {
          const code = body.promoCode.trim().toUpperCase();
          const promoRes = await tx.query(
            `SELECT * FROM promo_codes
             WHERE property_id = $1 AND UPPER(code) = $2
               AND active = TRUE
               AND valid_from <= CURRENT_DATE
               AND valid_until >= CURRENT_DATE
             FOR UPDATE`,
            [property.id, code]
          );
          const promo = promoRes.rows[0];
          if (!promo) throw jsonError("Invalid or expired promo code", 400);
          if (promo.max_uses != null && Number(promo.times_used) >= Number(promo.max_uses)) {
            throw jsonError("Promo code usage limit has been reached", 400);
          }

          const preview = calculateBookingPrice({
            basePrice: Number(room.price),
            weekendMultiplier: Number(room.weekend_price_multiplier),
            checkIn: body.checkIn,
            checkOut: body.checkOut,
            roomId: body.roomId,
            taxRate: property.taxRate,
          });
          if (preview.nights < Number(promo.min_nights)) {
            throw jsonError(
              `Promo ${code} requires a minimum stay of ${promo.min_nights} night(s)`,
              400
            );
          }
          promoId = Number(promo.id);
          promoInput = {
            code: promo.code,
            discountType: promo.discount_type,
            discountValue: Number(promo.discount_value),
          };
        }

        const pricing = calculateBookingPrice({
          basePrice: Number(room.price),
          weekendMultiplier: Number(room.weekend_price_multiplier),
          checkIn: body.checkIn,
          checkOut: body.checkOut,
          roomId: body.roomId,
          taxRate: property.taxRate,
          rateRules: rateRulesRes.rows.map((r: any) => ({
            id: Number(r.id),
            roomId: r.room_id ? Number(r.room_id) : null,
            name: r.name,
            startDate: String(r.start_date).slice(0, 10),
            endDate: String(r.end_date).slice(0, 10),
            multiplier: Number(r.multiplier),
            priority: Number(r.priority),
          })),
          promo: promoInput,
        });

        if (promoId) {
          await tx.query(
            `UPDATE promo_codes SET times_used = times_used + 1 WHERE id = $1`,
            [promoId]
          );
        }

        const email = body.guestEmail.toLowerCase();
        const guestProfileRes = await tx.query(
          `INSERT INTO guest_profiles (property_id, user_id, full_name, email, phone)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (property_id, email)
           DO UPDATE SET
             full_name = EXCLUDED.full_name,
             phone = COALESCE(NULLIF(EXCLUDED.phone, ''), guest_profiles.phone),
             user_id = COALESCE(guest_profiles.user_id, EXCLUDED.user_id),
             updated_at = NOW()
           RETURNING id, is_blacklisted`,
          [property.id, authUser ? authUser.id : null, body.guestName, email, body.guestPhone || null]
        );

        const guestProfile = guestProfileRes.rows[0];
        if (guestProfile.is_blacklisted && !staff) {
          throw jsonError("Unable to process reservation. Please contact the hotel directly.", 403);
        }

        const bookingRef = generateBookingRef();
        const initialStatus = staff && body.status ? body.status : "pending";
        const source = staff ? body.source : "direct";

        const insertRes = await tx.query(
          `INSERT INTO bookings (
            property_id, booking_ref, user_id, room_id, room_unit_id, guest_profile_id,
            guest_name, guest_email, guest_phone, check_in, check_out, adults, children,
            special_requests, promo_code, subtotal_amount, discount_amount, tax_amount,
            extras_total, total_price, status, payment_status, source, idempotency_key,
            checked_in_at, expires_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6,
            $7, $8, $9, $10::date, $11::date, $12, $13,
            $14, $15, $16, $17, $18,
            0, $19, $20, 'unpaid', $21, $22,
            CASE WHEN $20 = 'checked_in' THEN NOW() ELSE NULL END,
            CASE WHEN $20 = 'pending' THEN NOW() + INTERVAL '15 minutes' ELSE NULL END
          )
          RETURNING *`,
          [
            property.id,
            bookingRef,
            authUser && !staff ? authUser.id : authUser ? authUser.id : null,
            body.roomId,
            assignedUnitId,
            guestProfile.id,
            body.guestName,
            email,
            body.guestPhone,
            body.checkIn,
            body.checkOut,
            body.adults,
            body.children,
            body.specialRequests,
            promoInput?.code || null,
            pricing.subtotal,
            pricing.discount,
            pricing.tax,
            pricing.total,
            initialStatus,
            source,
            idempotencyKey,
          ]
        );

        const created = insertRes.rows[0];
        const invoiceNumber = generateInvoiceNumber(property.id);

        await tx.query(
          `INSERT INTO invoices (
            property_id, booking_id, invoice_number, room_subtotal,
            extras_subtotal, discount_amount, tax_amount, grand_total, amount_paid, status
          ) VALUES ($1, $2, $3, $4, 0, $5, $6, $7, 0, 'issued')`,
          [
            property.id,
            created.id,
            invoiceNumber,
            pricing.subtotal,
            pricing.discount,
            pricing.tax,
            pricing.total,
          ]
        );

        await logAudit(
          {
            propertyId: property.id,
            actor: authUser,
            actorEmail: authUser?.email ?? email,
            action: "booking.created",
            entityType: "booking",
            entityId: created.id,
            ipAddress,
            metadata: {
              bookingRef,
              roomId: body.roomId,
              unitNumber: assignedUnitNumber,
              total: pricing.total,
              source,
            },
          },
          tx
        );

        return {
          ...mapBooking({ ...created, room_name: room.name, unit_number: assignedUnitNumber }),
          invoiceNumber,
          pricing,
        };
      });

      return jsonResponse(result, 201);
    } catch (err: any) {
      if (err instanceof Response) return err;
      console.error("POST /api/bookings error:", err);
      return jsonError("Failed to create booking", 500);
    }
  }

  return jsonError("Method not allowed", 405);
};

export const config: Config = {
  path: "/api/bookings",
  rateLimit: {
    action: "rate_limit",
    aggregateBy: "ip",
    windowSize: 60,
    windowLimit: 30,
  },
};
