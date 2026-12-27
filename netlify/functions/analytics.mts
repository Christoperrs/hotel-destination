import type { Config, Context } from "@netlify/functions";
import { db } from "./_lib/db.mts";
import { requireRoles } from "./_lib/auth.mts";
import { resolveProperty } from "./_lib/tenant.mts";
import { jsonError, jsonResponse, SECURITY_HEADERS } from "./_lib/http.mts";

function csvEscape(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export default async (req: Request, context: Context) => {
  if (req.method !== "GET") {
    return jsonError("Method not allowed", 405);
  }

  try {
    const user = await requireRoles(req, context, [
      "property_admin",
      "manager",
      "accountant",
      "receptionist",
    ]);
    const property = await resolveProperty(req, user);
    const url = new URL(req.url);
    const days = Math.min(365, Math.max(1, Number(url.searchParams.get("days") || 30)));
    const format = url.searchParams.get("format");

    if (format === "csv") {
      const bookings = await db.sql`
        SELECT
          b.booking_ref, b.guest_name, b.guest_email, r.name AS room_name,
          ru.unit_number, b.check_in, b.check_out, b.source, b.status,
          b.payment_status, b.subtotal_amount, b.extras_total,
          b.discount_amount, b.tax_amount, b.total_price, b.created_at
        FROM bookings b
        JOIN rooms r ON r.id = b.room_id
        LEFT JOIN room_units ru ON ru.id = b.room_unit_id
        WHERE b.property_id = ${property.id}
          AND b.created_at >= NOW() - (${days} || ' days')::interval
        ORDER BY b.created_at DESC
      `;

      const header = [
        "Booking Ref",
        "Guest Name",
        "Guest Email",
        "Room",
        "Unit",
        "Check-In",
        "Check-Out",
        "Source",
        "Status",
        "Payment Status",
        "Room Subtotal",
        "Extras Total",
        "Discount",
        "Tax",
        "Total Price",
        "Created At",
      ].join(",");

      const lines = bookings.map((b: any) =>
        [
          b.booking_ref,
          b.guest_name,
          b.guest_email,
          b.room_name,
          b.unit_number || "",
          String(b.check_in).slice(0, 10),
          String(b.check_out).slice(0, 10),
          b.source,
          b.status,
          b.payment_status,
          b.subtotal_amount,
          b.extras_total,
          b.discount_amount,
          b.tax_amount,
          b.total_price,
          new Date(b.created_at).toISOString(),
        ]
          .map(csvEscape)
          .join(",")
      );

      const csv = [header, ...lines].join("\n");
      return new Response(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${property.slug}-bookings-${days}d.csv"`,
          "Cache-Control": "private, no-store, max-age=0",
          ...SECURITY_HEADERS,
        },
      });
    }

    const [unitStats] = await db.sql`
      SELECT
        COUNT(*)::int AS total_units,
        COUNT(*) FILTER (WHERE housekeeping_status = 'clean')::int AS clean_units,
        COUNT(*) FILTER (WHERE housekeeping_status = 'inspected')::int AS inspected_units,
        COUNT(*) FILTER (WHERE housekeeping_status = 'dirty')::int AS dirty_units,
        COUNT(*) FILTER (WHERE housekeeping_status = 'cleaning')::int AS cleaning_units,
        COUNT(*) FILTER (WHERE housekeeping_status = 'out_of_order')::int AS ooo_units
      FROM room_units
      WHERE property_id = ${property.id}
    `;

    const [bookingStats] = await db.sql`
      SELECT
        COUNT(*)::int AS total_bookings,
        COUNT(*) FILTER (WHERE status != 'cancelled')::int AS active_bookings,
        COUNT(*) FILTER (WHERE check_in = CURRENT_DATE AND status IN ('pending', 'confirmed'))::int AS arrivals_today,
        COUNT(*) FILTER (WHERE status = 'checked_in')::int AS in_house,
        COUNT(*) FILTER (WHERE check_out = CURRENT_DATE AND status = 'checked_in')::int AS departures_today,
        COALESCE(SUM(GREATEST(1, (check_out - check_in))) FILTER (WHERE status != 'cancelled'), 0)::int AS occupied_unit_nights,
        COALESCE(SUM(subtotal_amount - discount_amount) FILTER (WHERE status != 'cancelled'), 0)::numeric AS room_revenue,
        COALESCE(SUM(extras_total) FILTER (WHERE status != 'cancelled'), 0)::numeric AS extras_revenue
      FROM bookings
      WHERE property_id = ${property.id}
        AND created_at >= NOW() - (${days} || ' days')::interval
    `;

    const [paymentStats] = await db.sql`
      SELECT
        COALESCE(SUM(amount) FILTER (WHERE status = 'paid'), 0)::numeric AS collected_payments,
        COALESCE(SUM(amount) FILTER (WHERE status = 'refunded'), 0)::numeric AS refunded_payments
      FROM payments
      WHERE property_id = ${property.id}
        AND created_at >= NOW() - (${days} || ' days')::interval
    `;

    const byMethod = await db.sql`
      SELECT method, COALESCE(SUM(amount), 0)::numeric AS total, COUNT(*)::int AS count
      FROM payments
      WHERE property_id = ${property.id}
        AND status = 'paid'
        AND created_at >= NOW() - (${days} || ' days')::interval
      GROUP BY method
      ORDER BY total DESC
    `;

    const [openTasks] = await db.sql`
      SELECT
        (SELECT COUNT(*)::int FROM housekeeping_tasks WHERE property_id = ${property.id} AND status IN ('pending', 'in_progress')) AS pending_housekeeping,
        (SELECT COUNT(*)::int FROM maintenance_tickets WHERE property_id = ${property.id} AND status IN ('open', 'in_progress')) AS open_maintenance,
        (SELECT COUNT(*)::int FROM contact_messages WHERE property_id = ${property.id} AND status = 'new') AS unread_messages,
        (SELECT COUNT(*)::int FROM guest_profiles WHERE property_id = ${property.id}) AS total_guests
    `;

    const totalUnits = Number(unitStats?.total_units || 0);
    const activeUnits = Math.max(0, totalUnits - Number(unitStats?.ooo_units || 0));
    const availableUnitNights = Math.max(1, activeUnits * days);
    const occupiedUnitNights = Number(bookingStats?.occupied_unit_nights || 0);
    const roomRevenue = Number(bookingStats?.room_revenue || 0);
    const extrasRevenue = Number(bookingStats?.extras_revenue || 0);
    const occupancyRate =
      activeUnits > 0
        ? Math.min(100, Math.round((occupiedUnitNights / availableUnitNights) * 10000) / 100)
        : 0;
    const adr =
      occupiedUnitNights > 0
        ? Math.round((roomRevenue / occupiedUnitNights) * 100) / 100
        : 0;
    const revpar =
      activeUnits > 0
        ? Math.round((roomRevenue / availableUnitNights) * 100) / 100
        : 0;

    return jsonResponse({
      rangeDays: days,
      property: {
        id: property.id,
        name: property.name,
        slug: property.slug,
        plan: property.plan,
        currency: property.currency,
        subscriptionStatus: property.subscriptionStatus,
        maxRoomUnits: property.maxRoomUnits,
        maxStaff: property.maxStaff,
      },
      kpis: {
        occupancyRate,
        adr,
        revpar,
        roomRevenue: Math.round(roomRevenue * 100) / 100,
        extrasRevenue: Math.round(extrasRevenue * 100) / 100,
        totalRevenue: Math.round((roomRevenue + extrasRevenue) * 100) / 100,
        collectedPayments: Number(paymentStats?.collected_payments || 0),
        refundedPayments: Number(paymentStats?.refunded_payments || 0),
        totalBookings: Number(bookingStats?.total_bookings || 0),
        activeBookings: Number(bookingStats?.active_bookings || 0),
        occupiedUnitNights,
      },
      operations: {
        arrivalsToday: Number(bookingStats?.arrivals_today || 0),
        inHouse: Number(bookingStats?.in_house || 0),
        departuresToday: Number(bookingStats?.departures_today || 0),
        pendingHousekeeping: Number(openTasks?.pending_housekeeping || 0),
        openMaintenance: Number(openTasks?.open_maintenance || 0),
        unreadMessages: Number(openTasks?.unread_messages || 0),
        totalGuests: Number(openTasks?.total_guests || 0),
      },
      units: {
        total: totalUnits,
        clean: Number(unitStats?.clean_units || 0),
        inspected: Number(unitStats?.inspected_units || 0),
        dirty: Number(unitStats?.dirty_units || 0),
        cleaning: Number(unitStats?.cleaning_units || 0),
        outOfOrder: Number(unitStats?.ooo_units || 0),
      },
      paymentsByMethod: byMethod.map((r: any) => ({
        method: r.method,
        total: Number(r.total),
        count: Number(r.count),
      })),
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("GET /api/analytics error:", err);
    return jsonError("Failed to compute analytics", 500);
  }
};

export const config: Config = {
  path: "/api/analytics",
};
