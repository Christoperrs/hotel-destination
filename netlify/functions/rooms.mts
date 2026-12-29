import type { Config, Context } from "@netlify/functions";
import { db, withTransaction } from "./_lib/db.mts";
import { getAuthUser, requireRoles } from "./_lib/auth.mts";
import { resolveProperty } from "./_lib/tenant.mts";
import { logAudit } from "./_lib/audit.mts";
import {
  getClientIp,
  jsonError,
  jsonResponse,
  parseJsonBody,
  publicCachedJson,
  safePurgeTags,
} from "./_lib/http.mts";
import { createRoomSchema } from "./_lib/validation.mts";

function mapRoom(row: any) {
  return {
    id: String(row.id),
    propertyId: Number(row.property_id),
    name: row.name,
    type: row.type,
    description: row.description,
    shortDescription: row.short_description,
    price: Number(row.price),
    capacity: Number(row.capacity),
    size: Number(row.size),
    beds: row.beds,
    images: row.images || [],
    amenities: row.amenities || [],
    featured: Boolean(row.featured),
    rating: Number(row.rating),
    reviewCount: Number(row.review_count),
    available: Boolean(row.available),
    totalUnits: Number(row.total_units ?? 0),
    availableUnits: Number(row.available_units ?? row.total_units ?? 0),
    weekendPriceMultiplier: Number(row.weekend_price_multiplier),
    holidayPriceMultiplier: Number(row.holiday_price_multiplier),
  };
}

export default async (req: Request, context: Context) => {
  if (req.method === "GET") {
    try {
      const authUser = await getAuthUser(req, context);
      const property = await resolveProperty(req, authUser);
      const url = new URL(req.url);
      const type = url.searchParams.get("type");
      const featured = url.searchParams.get("featured");
      const checkIn = url.searchParams.get("checkIn");
      const checkOut = url.searchParams.get("checkOut");
      const guests = Number(url.searchParams.get("guests") || 0);

      let rows = await db.sql`
        SELECT
          r.*,
          COUNT(ru.id) FILTER (WHERE ru.housekeeping_status != 'out_of_order')::int AS total_units
        FROM rooms r
        LEFT JOIN room_units ru ON ru.room_id = r.id
        WHERE r.property_id = ${property.id}
        GROUP BY r.id
        ORDER BY r.id ASC
      `;

      if (type && type !== "all") {
        rows = rows.filter((r: any) => r.type === type);
      }
      if (featured === "true") {
        rows = rows.filter((r: any) => r.featured);
      }
      if (guests > 0) {
        rows = rows.filter((r: any) => Number(r.capacity) >= guests);
      }

      if (checkIn && checkOut && /^\d{4}-\d{2}-\d{2}$/.test(checkIn) && /^\d{4}-\d{2}-\d{2}$/.test(checkOut)) {
        const bookedUnits = await db.sql<{ room_id: number; booked_count: number }>`
          SELECT room_id, COUNT(DISTINCT room_unit_id)::int AS booked_count
          FROM bookings
          WHERE property_id = ${property.id}
            AND status != 'cancelled'
            AND (status != 'pending' OR expires_at IS NULL OR expires_at >= NOW())
            AND check_in < ${checkOut}::date
            AND check_out > ${checkIn}::date
          GROUP BY room_id
        `;

        const bookedUnassigned = await db.sql<{ room_id: number; unassigned_count: number }>`
          SELECT room_id, COUNT(*)::int AS unassigned_count
          FROM bookings
          WHERE property_id = ${property.id}
            AND status != 'cancelled'
            AND (status != 'pending' OR expires_at IS NULL OR expires_at >= NOW())
            AND room_unit_id IS NULL
            AND check_in < ${checkOut}::date
            AND check_out > ${checkIn}::date
          GROUP BY room_id
        `;

        const bookedMap = new Map<number, number>();
        for (const b of bookedUnits) {
          bookedMap.set(Number(b.room_id), (bookedMap.get(Number(b.room_id)) || 0) + Number(b.booked_count));
        }
        for (const b of bookedUnassigned) {
          bookedMap.set(Number(b.room_id), (bookedMap.get(Number(b.room_id)) || 0) + Number(b.unassigned_count));
        }

        const enriched = rows.map((r: any) => {
          const total = Number(r.total_units || 0);
          const used = bookedMap.get(Number(r.id)) || 0;
          const avail = Math.max(0, total - used);
          return mapRoom({
            ...r,
            available_units: avail,
            available: Boolean(r.available) && (total === 0 ? used === 0 : avail > 0),
          });
        });

        // Date-availability queries are dynamic and must never be publicly cached.
        return jsonResponse(enriched);
      }

      const mapped = rows.map((r: any) =>
        mapRoom({ ...r, available_units: Number(r.total_units || 0) })
      );

      return publicCachedJson(mapped, {
        tags: [`rooms-${property.id}`],
        varyQuery: ["property", "type", "featured", "guests"],
        ttl: 60,
        swr: 300,
      });
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("GET /api/rooms error:", err);
      return jsonError("Failed to fetch rooms", 500);
    }
  }

  if (req.method === "POST") {
    try {
      const user = await requireRoles(req, context, ["property_admin", "manager"]);
      const property = await resolveProperty(req, user);
      const body = await parseJsonBody(req, createRoomSchema);
      const ipAddress = getClientIp(req, context);

      const created = await withTransaction(async (tx) => {
        if (body.initialUnits && body.initialUnits.length > 0) {
          const unitCountRes = await tx.query(
            `SELECT COUNT(*)::int AS cnt FROM room_units WHERE property_id = $1`,
            [property.id]
          );
          const currentCount = Number(unitCountRes.rows[0]?.cnt || 0);
          if (currentCount + body.initialUnits.length > property.maxRoomUnits) {
            throw jsonError(
              `Room unit quota exceeded (${currentCount}/${property.maxRoomUnits} on ${property.plan} plan)`,
              403
            );
          }
        }

        const images = JSON.stringify(body.images || []);
        const amenities = JSON.stringify(body.amenities || []);

        const roomRes = await tx.query(
          `INSERT INTO rooms (
            property_id, name, type, description, short_description, price, capacity, size,
            beds, images, amenities, featured, available,
            weekend_price_multiplier, holiday_price_multiplier
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb, $12, $13, $14, $15)
          RETURNING *`,
          [
            property.id,
            body.name,
            body.type,
            body.description,
            body.shortDescription,
            body.price,
            body.capacity,
            body.size,
            body.beds,
            images,
            amenities,
            body.featured,
            body.available,
            body.weekendPriceMultiplier,
            body.holidayPriceMultiplier,
          ]
        );
        const room = roomRes.rows[0];

        if (body.initialUnits && body.initialUnits.length > 0) {
          for (const u of body.initialUnits) {
            await tx.query(
              `INSERT INTO room_units (property_id, room_id, unit_number, floor, housekeeping_status)
               VALUES ($1, $2, $3, $4, 'clean')`,
              [property.id, room.id, u.unitNumber, u.floor]
            );
          }
        }

        await logAudit(
          {
            propertyId: property.id,
            actor: user,
            action: "room.created",
            entityType: "room",
            entityId: room.id,
            ipAddress,
            metadata: { name: room.name, unitsAdded: body.initialUnits.length },
          },
          tx
        );

        return {
          ...room,
          total_units: body.initialUnits.length,
          available_units: body.initialUnits.length,
        };
      });

      await safePurgeTags([`rooms-${property.id}`]);
      return jsonResponse(mapRoom(created), 201);
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("POST /api/rooms error:", err);
      return jsonError("Failed to create room", 500);
    }
  }

  return jsonError("Method not allowed", 405);
};

export const config: Config = {
  path: "/api/rooms",
};
