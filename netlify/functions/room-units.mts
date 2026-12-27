import type { Config, Context } from "@netlify/functions";
import { db } from "./_lib/db.mts";
import { requireRoles } from "./_lib/auth.mts";
import { resolveProperty } from "./_lib/tenant.mts";
import { logAudit } from "./_lib/audit.mts";
import {
  getClientIp,
  jsonError,
  jsonResponse,
  parseJsonBody,
  safePurgeTags,
} from "./_lib/http.mts";
import {
  createRoomUnitSchema,
  STAFF_ROLES,
  updateRoomUnitSchema,
} from "./_lib/validation.mts";

function mapUnit(row: any) {
  return {
    id: String(row.id),
    propertyId: Number(row.property_id),
    roomId: String(row.room_id),
    roomName: row.room_name || undefined,
    roomType: row.room_type || undefined,
    unitNumber: row.unit_number,
    floor: Number(row.floor),
    housekeepingStatus: row.housekeeping_status,
    notes: row.notes || "",
    currentGuestName: row.current_guest_name || null,
    currentBookingRef: row.current_booking_ref || null,
    updatedAt: row.updated_at,
  };
}

export default async (req: Request, context: Context) => {
  if (req.method === "GET") {
    try {
      const user = await requireRoles(req, context, STAFF_ROLES);
      const property = await resolveProperty(req, user);
      const url = new URL(req.url);
      const roomId = url.searchParams.get("roomId");

      const rows = roomId
        ? await db.sql`
            SELECT
              ru.*,
              r.name AS room_name,
              r.type AS room_type,
              b.guest_name AS current_guest_name,
              b.booking_ref AS current_booking_ref
            FROM room_units ru
            JOIN rooms r ON r.id = ru.room_id
            LEFT JOIN bookings b ON b.room_unit_id = ru.id AND b.status = 'checked_in'
            WHERE ru.property_id = ${property.id} AND ru.room_id = ${Number(roomId)}
            ORDER BY ru.floor ASC, ru.unit_number ASC
          `
        : await db.sql`
            SELECT
              ru.*,
              r.name AS room_name,
              r.type AS room_type,
              b.guest_name AS current_guest_name,
              b.booking_ref AS current_booking_ref
            FROM room_units ru
            JOIN rooms r ON r.id = ru.room_id
            LEFT JOIN bookings b ON b.room_unit_id = ru.id AND b.status = 'checked_in'
            WHERE ru.property_id = ${property.id}
            ORDER BY ru.floor ASC, ru.unit_number ASC
          `;

      return jsonResponse(rows.map(mapUnit));
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("GET /api/room-units error:", err);
      return jsonError("Failed to fetch room units", 500);
    }
  }

  if (req.method === "POST") {
    try {
      const user = await requireRoles(req, context, ["property_admin", "manager"]);
      const property = await resolveProperty(req, user);
      const body = await parseJsonBody(req, createRoomUnitSchema);

      const [room] = await db.sql`
        SELECT id, name FROM rooms WHERE id = ${body.roomId} AND property_id = ${property.id} LIMIT 1
      `;
      if (!room) {
        return jsonError("Room type not found", 404);
      }

      const [countRow] = await db.sql<{ cnt: number }>`
        SELECT COUNT(*)::int AS cnt FROM room_units WHERE property_id = ${property.id}
      `;
      if (Number(countRow?.cnt || 0) >= property.maxRoomUnits) {
        return jsonError(
          `SaaS quota reached: maximum ${property.maxRoomUnits} room units allowed on ${property.plan} plan`,
          403
        );
      }

      const [created] = await db.sql`
        INSERT INTO room_units (property_id, room_id, unit_number, floor, housekeeping_status, notes)
        VALUES (${property.id}, ${body.roomId}, ${body.unitNumber}, ${body.floor}, ${body.housekeepingStatus}, ${body.notes})
        RETURNING *
      `;

      await logAudit({
        propertyId: property.id,
        actor: user,
        action: "room_unit.created",
        entityType: "room_unit",
        entityId: created.id,
        ipAddress: getClientIp(req, context),
        metadata: { unitNumber: body.unitNumber, roomId: body.roomId },
      });

      await safePurgeTags([`rooms-${property.id}`, `room-${body.roomId}`]);
      return jsonResponse(mapUnit({ ...created, room_name: room.name }), 201);
    } catch (err: any) {
      if (err instanceof Response) return err;
      if (err?.code === "23505") {
        return jsonError("Unit number already exists in this property", 409);
      }
      console.error("POST /api/room-units error:", err);
      return jsonError("Failed to create room unit", 500);
    }
  }

  if (req.method === "PATCH") {
    try {
      const user = await requireRoles(req, context, [
        "property_admin",
        "manager",
        "receptionist",
        "housekeeping",
      ]);
      const property = await resolveProperty(req, user);
      const body = await parseJsonBody(req, updateRoomUnitSchema);

      const [existing] = await db.sql`
        SELECT * FROM room_units WHERE id = ${body.id} AND property_id = ${property.id} LIMIT 1
      `;
      if (!existing) {
        return jsonError("Room unit not found", 404);
      }

      const [updated] = await db.sql`
        UPDATE room_units
        SET
          housekeeping_status = ${body.housekeepingStatus ?? existing.housekeeping_status},
          floor = ${body.floor ?? Number(existing.floor)},
          notes = ${body.notes !== undefined ? body.notes : existing.notes},
          updated_at = NOW()
        WHERE id = ${body.id} AND property_id = ${property.id}
        RETURNING *
      `;

      await logAudit({
        propertyId: property.id,
        actor: user,
        action: "room_unit.updated",
        entityType: "room_unit",
        entityId: updated.id,
        ipAddress: getClientIp(req, context),
        metadata: { housekeepingStatus: updated.housekeeping_status },
      });

      await safePurgeTags([`rooms-${property.id}`, `room-${updated.room_id}`]);
      return jsonResponse(mapUnit(updated));
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("PATCH /api/room-units error:", err);
      return jsonError("Failed to update room unit", 500);
    }
  }

  if (req.method === "DELETE") {
    try {
      const user = await requireRoles(req, context, ["property_admin", "manager"]);
      const property = await resolveProperty(req, user);
      const id = Number(new URL(req.url).searchParams.get("id"));
      if (!id) return jsonError("Unit ID is required", 400);

      const activeBooking = await db.sql`
        SELECT id FROM bookings
        WHERE room_unit_id = ${id} AND property_id = ${property.id}
          AND status IN ('pending', 'confirmed', 'checked_in')
        LIMIT 1
      `;
      if (activeBooking.length > 0) {
        return jsonError("Cannot delete a room unit with active bookings", 409);
      }

      const [deleted] = await db.sql`
        DELETE FROM room_units WHERE id = ${id} AND property_id = ${property.id} RETURNING id, room_id, unit_number
      `;
      if (!deleted) return jsonError("Room unit not found", 404);

      await logAudit({
        propertyId: property.id,
        actor: user,
        action: "room_unit.deleted",
        entityType: "room_unit",
        entityId: id,
        ipAddress: getClientIp(req, context),
        metadata: { unitNumber: deleted.unit_number },
      });

      await safePurgeTags([`rooms-${property.id}`, `room-${deleted.room_id}`]);
      return jsonResponse({ deleted: true, id: String(id) });
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("DELETE /api/room-units error:", err);
      return jsonError("Failed to delete room unit", 500);
    }
  }

  return jsonError("Method not allowed", 405);
};

export const config: Config = {
  path: "/api/room-units",
};
