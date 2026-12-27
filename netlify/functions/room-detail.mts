import type { Config, Context } from "@netlify/functions";
import { db } from "./_lib/db.mts";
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
import { updateRoomSchema } from "./_lib/validation.mts";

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
    weekendPriceMultiplier: Number(row.weekend_price_multiplier),
    holidayPriceMultiplier: Number(row.holiday_price_multiplier),
  };
}

export default async (req: Request, context: Context) => {
  const id = Number(context.params.id);
  if (!id || Number.isNaN(id)) {
    return jsonError("Invalid room ID", 400);
  }

  if (req.method === "GET") {
    try {
      const authUser = await getAuthUser(req, context);
      const property = await resolveProperty(req, authUser);

      const [room] = await db.sql`
        SELECT * FROM rooms
        WHERE id = ${id} AND property_id = ${property.id}
        LIMIT 1
      `;
      if (!room) {
        return jsonError("Room not found", 404);
      }

      const reviews = await db.sql`
        SELECT id, author_name, rating, comment, created_at
        FROM reviews
        WHERE room_id = ${id} AND property_id = ${property.id}
        ORDER BY created_at DESC
        LIMIT 50
      `;

      const units = await db.sql`
        SELECT id, unit_number, floor, housekeeping_status
        FROM room_units
        WHERE room_id = ${id} AND property_id = ${property.id}
        ORDER BY floor ASC, unit_number ASC
      `;

      return publicCachedJson(
        {
          ...mapRoom(room),
          totalUnits: units.filter((u: any) => u.housekeeping_status !== "out_of_order").length,
          units: units.map((u: any) => ({
            id: String(u.id),
            unitNumber: u.unit_number,
            floor: Number(u.floor),
            housekeepingStatus: u.housekeeping_status,
          })),
          reviews: reviews.map((r: any) => ({
            id: String(r.id),
            authorName: r.author_name,
            rating: Number(r.rating),
            comment: r.comment,
            createdAt: r.created_at,
          })),
        },
        {
          tags: [`rooms-${property.id}`, `room-${id}`],
          varyQuery: ["property"],
          ttl: 60,
          swr: 300,
        }
      );
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("GET /api/rooms/:id error:", err);
      return jsonError("Failed to fetch room", 500);
    }
  }

  if (req.method === "PATCH") {
    try {
      const user = await requireRoles(req, context, ["property_admin", "manager"]);
      const property = await resolveProperty(req, user);
      const body = await parseJsonBody(req, updateRoomSchema);

      const [existing] = await db.sql`
        SELECT * FROM rooms WHERE id = ${id} AND property_id = ${property.id} LIMIT 1
      `;
      if (!existing) {
        return jsonError("Room not found", 404);
      }

      const images =
        body.images !== undefined
          ? JSON.stringify(body.images)
          : JSON.stringify(existing.images);
      const amenities =
        body.amenities !== undefined
          ? JSON.stringify(body.amenities)
          : JSON.stringify(existing.amenities);

      const [updated] = await db.sql`
        UPDATE rooms
        SET
          name = ${body.name ?? existing.name},
          type = ${body.type ?? existing.type},
          description = ${body.description ?? existing.description},
          short_description = ${body.shortDescription ?? existing.short_description},
          price = ${body.price != null ? body.price : Number(existing.price)},
          capacity = ${body.capacity != null ? body.capacity : Number(existing.capacity)},
          size = ${body.size != null ? body.size : Number(existing.size)},
          beds = ${body.beds ?? existing.beds},
          images = ${images}::jsonb,
          amenities = ${amenities}::jsonb,
          featured = ${body.featured !== undefined ? body.featured : existing.featured},
          available = ${body.available !== undefined ? body.available : existing.available},
          weekend_price_multiplier = ${
            body.weekendPriceMultiplier != null
              ? body.weekendPriceMultiplier
              : Number(existing.weekend_price_multiplier)
          },
          holiday_price_multiplier = ${
            body.holidayPriceMultiplier != null
              ? body.holidayPriceMultiplier
              : Number(existing.holiday_price_multiplier)
          }
        WHERE id = ${id} AND property_id = ${property.id}
        RETURNING *
      `;

      await logAudit({
        propertyId: property.id,
        actor: user,
        action: "room.updated",
        entityType: "room",
        entityId: id,
        ipAddress: getClientIp(req, context),
      });

      await safePurgeTags([`rooms-${property.id}`, `room-${id}`]);
      return jsonResponse(mapRoom(updated));
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("PATCH /api/rooms/:id error:", err);
      return jsonError("Failed to update room", 500);
    }
  }

  if (req.method === "DELETE") {
    try {
      const user = await requireRoles(req, context, ["property_admin", "manager"]);
      const property = await resolveProperty(req, user);

      const [deleted] = await db.sql`
        DELETE FROM rooms WHERE id = ${id} AND property_id = ${property.id} RETURNING id
      `;
      if (!deleted) {
        return jsonError("Room not found", 404);
      }

      await logAudit({
        propertyId: property.id,
        actor: user,
        action: "room.deleted",
        entityType: "room",
        entityId: id,
        ipAddress: getClientIp(req, context),
      });

      await safePurgeTags([`rooms-${property.id}`, `room-${id}`]);
      return jsonResponse({ deleted: true, id: String(id) });
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("DELETE /api/rooms/:id error:", err);
      return jsonError("Cannot delete room with existing bookings", 409);
    }
  }

  return jsonError("Method not allowed", 405);
};

export const config: Config = {
  path: "/api/rooms/:id",
};
