import type { Config, Context } from "@netlify/functions";
import { db, withTransaction } from "./_lib/db.mts";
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
  createHousekeepingSchema,
  STAFF_ROLES,
  updateHousekeepingSchema,
} from "./_lib/validation.mts";

export default async (req: Request, context: Context) => {
  const url = new URL(req.url);

  if (req.method === "GET") {
    try {
      const user = await requireRoles(req, context, STAFF_ROLES);
      const property = await resolveProperty(req, user);
      const type = url.searchParams.get("type") || "tasks";

      if (type === "maintenance") {
        const rows = await db.sql`
          SELECT
            mt.*,
            ru.unit_number,
            r.name AS room_name,
            u.first_name || ' ' || u.last_name AS reported_by_name
          FROM maintenance_tickets mt
          JOIN room_units ru ON ru.id = mt.room_unit_id
          JOIN rooms r ON r.id = ru.room_id
          LEFT JOIN users u ON u.id = mt.reported_by_user_id
          WHERE mt.property_id = ${property.id}
          ORDER BY
            CASE mt.status WHEN 'open' THEN 1 WHEN 'in_progress' THEN 2 ELSE 3 END,
            mt.created_at DESC
          LIMIT 200
        `;
        return jsonResponse(
          rows.map((m: any) => ({
            id: String(m.id),
            roomUnitId: String(m.room_unit_id),
            unitNumber: m.unit_number,
            roomName: m.room_name,
            reportedByName: m.reported_by_name || null,
            title: m.title,
            description: m.description || "",
            priority: m.priority,
            status: m.status,
            blocksRoom: Boolean(m.blocks_room),
            resolvedAt: m.resolved_at,
            createdAt: m.created_at,
          }))
        );
      }

      const rows = await db.sql`
        SELECT
          ht.*,
          ru.unit_number,
          ru.floor,
          ru.housekeeping_status,
          r.name AS room_name,
          u.first_name || ' ' || u.last_name AS assigned_to_name
        FROM housekeeping_tasks ht
        JOIN room_units ru ON ru.id = ht.room_unit_id
        JOIN rooms r ON r.id = ru.room_id
        LEFT JOIN users u ON u.id = ht.assigned_to_user_id
        WHERE ht.property_id = ${property.id}
        ORDER BY
          CASE ht.status WHEN 'pending' THEN 1 WHEN 'in_progress' THEN 2 WHEN 'completed' THEN 3 ELSE 4 END,
          ht.created_at DESC
        LIMIT 200
      `;

      return jsonResponse(
        rows.map((t: any) => ({
          id: String(t.id),
          roomUnitId: String(t.room_unit_id),
          unitNumber: t.unit_number,
          floor: Number(t.floor),
          housekeepingStatus: t.housekeeping_status,
          roomName: t.room_name,
          bookingId: t.booking_id ? String(t.booking_id) : null,
          assignedToUserId: t.assigned_to_user_id ? String(t.assigned_to_user_id) : null,
          assignedToName: t.assigned_to_name || null,
          taskType: t.task_type,
          priority: t.priority,
          status: t.status,
          notes: t.notes || "",
          completedAt: t.completed_at,
          createdAt: t.created_at,
        }))
      );
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("GET /api/housekeeping error:", err);
      return jsonError("Failed to fetch housekeeping data", 500);
    }
  }

  if (req.method === "POST") {
    try {
      const user = await requireRoles(req, context, STAFF_ROLES);
      const property = await resolveProperty(req, user);
      const body = await parseJsonBody(req, createHousekeepingSchema);
      const ipAddress = getClientIp(req, context);

      if (body.type === "maintenance") {
        if (!body.title) return jsonError("Maintenance ticket title is required", 400);

        const created = await withTransaction(async (tx) => {
          const uRes = await tx.query(
            `SELECT id, room_id, unit_number FROM room_units WHERE id = $1 AND property_id = $2 LIMIT 1`,
            [body.roomUnitId, property.id]
          );
          const unit = uRes.rows[0];
          if (!unit) throw jsonError("Room unit not found", 404);

          const ins = await tx.query(
            `INSERT INTO maintenance_tickets (
              property_id, room_unit_id, reported_by_user_id, title, description, priority, status, blocks_room
            ) VALUES ($1, $2, $3, $4, $5, $6, 'open', $7)
            RETURNING *`,
            [
              property.id,
              body.roomUnitId,
              user.id,
              body.title,
              body.description || body.notes,
              body.priority === "urgent" ? "critical" : body.priority,
              body.blocksRoom,
            ]
          );

          if (body.blocksRoom) {
            await tx.query(
              `UPDATE room_units SET housekeeping_status = 'out_of_order', updated_at = NOW() WHERE id = $1`,
              [body.roomUnitId]
            );
          }

          await logAudit(
            {
              propertyId: property.id,
              actor: user,
              action: "maintenance.created",
              entityType: "maintenance_ticket",
              entityId: ins.rows[0].id,
              ipAddress,
              metadata: { unitNumber: unit.unit_number, blocksRoom: body.blocksRoom },
            },
            tx
          );

          return { ticket: ins.rows[0], unit };
        });

        if (body.blocksRoom) {
          await safePurgeTags([`rooms-${property.id}`, `room-${created.unit.room_id}`]);
        }

        return jsonResponse(
          {
            id: String(created.ticket.id),
            roomUnitId: String(created.ticket.room_unit_id),
            unitNumber: created.unit.unit_number,
            title: created.ticket.title,
            status: created.ticket.status,
            blocksRoom: Boolean(created.ticket.blocks_room),
          },
          201
        );
      }

      const [unit] = await db.sql`
        SELECT id, unit_number FROM room_units WHERE id = ${body.roomUnitId} AND property_id = ${property.id} LIMIT 1
      `;
      if (!unit) return jsonError("Room unit not found", 404);

      const [task] = await db.sql`
        INSERT INTO housekeeping_tasks (
          property_id, room_unit_id, booking_id, assigned_to_user_id, task_type, priority, status, notes
        ) VALUES (
          ${property.id},
          ${body.roomUnitId},
          ${body.bookingId || null},
          ${body.assignedToUserId || null},
          ${body.taskType},
          ${body.priority === "critical" ? "urgent" : body.priority},
          'pending',
          ${body.notes}
        )
        RETURNING *
      `;

      await logAudit({
        propertyId: property.id,
        actor: user,
        action: "housekeeping.task_created",
        entityType: "housekeeping_task",
        entityId: task.id,
        ipAddress,
        metadata: { unitNumber: unit.unit_number, taskType: body.taskType },
      });

      return jsonResponse(
        {
          id: String(task.id),
          roomUnitId: String(task.room_unit_id),
          unitNumber: unit.unit_number,
          taskType: task.task_type,
          status: task.status,
        },
        201
      );
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("POST /api/housekeeping error:", err);
      return jsonError("Failed to create housekeeping record", 500);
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
      const body = await parseJsonBody(req, updateHousekeepingSchema);
      const ipAddress = getClientIp(req, context);

      if (body.type === "maintenance") {
        const res = await withTransaction(async (tx) => {
          const curRes = await tx.query(
            `SELECT mt.*, ru.room_id FROM maintenance_tickets mt
             JOIN room_units ru ON ru.id = mt.room_unit_id
             WHERE mt.id = $1 AND mt.property_id = $2 LIMIT 1`,
            [body.id, property.id]
          );
          const ticket = curRes.rows[0];
          if (!ticket) throw jsonError("Maintenance ticket not found", 404);

          const upd = await tx.query(
            `UPDATE maintenance_tickets
             SET
               status = $1,
               resolved_at = CASE WHEN $1 = 'resolved' THEN NOW() ELSE resolved_at END
             WHERE id = $2
             RETURNING *`,
            [body.status, body.id]
          );

          if (body.status === "resolved" && ticket.blocks_room) {
            await tx.query(
              `UPDATE room_units SET housekeeping_status = 'dirty', updated_at = NOW() WHERE id = $1`,
              [ticket.room_unit_id]
            );
          }

          await logAudit(
            {
              propertyId: property.id,
              actor: user,
              action: "maintenance.updated",
              entityType: "maintenance_ticket",
              entityId: body.id,
              ipAddress,
              metadata: { status: body.status },
            },
            tx
          );

          return { ticket: upd.rows[0], roomId: ticket.room_id, blocksRoom: ticket.blocks_room };
        });

        if (res.blocksRoom && body.status === "resolved") {
          await safePurgeTags([`rooms-${property.id}`, `room-${res.roomId}`]);
        }

        return jsonResponse({ id: String(res.ticket.id), status: res.ticket.status });
      }

      const taskRes = await withTransaction(async (tx) => {
        const curRes = await tx.query(
          `SELECT * FROM housekeeping_tasks WHERE id = $1 AND property_id = $2 LIMIT 1`,
          [body.id, property.id]
        );
        const task = curRes.rows[0];
        if (!task) throw jsonError("Task not found", 404);

        const upd = await tx.query(
          `UPDATE housekeeping_tasks
           SET
             status = $1,
             assigned_to_user_id = COALESCE($2, assigned_to_user_id),
             notes = COALESCE($3, notes),
             completed_at = CASE WHEN $1 IN ('completed', 'inspected') THEN NOW() ELSE completed_at END
           WHERE id = $4
           RETURNING *`,
          [body.status, body.assignedToUserId ?? null, body.notes ?? null, body.id]
        );

        let nextRoomStatus: string | null = null;
        if (body.status === "in_progress") nextRoomStatus = "cleaning";
        else if (body.status === "completed") nextRoomStatus = "clean";
        else if (body.status === "inspected") nextRoomStatus = "inspected";

        if (nextRoomStatus) {
          await tx.query(
            `UPDATE room_units
             SET housekeeping_status = $1, updated_at = NOW()
             WHERE id = $2 AND housekeeping_status != 'out_of_order'`,
            [nextRoomStatus, task.room_unit_id]
          );
        }

        await logAudit(
          {
            propertyId: property.id,
            actor: user,
            action: "housekeeping.task_updated",
            entityType: "housekeeping_task",
            entityId: body.id,
            ipAddress,
            metadata: { status: body.status, nextRoomStatus },
          },
          tx
        );

        return upd.rows[0];
      });

      return jsonResponse({ id: String(taskRes.id), status: taskRes.status });
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("PATCH /api/housekeeping error:", err);
      return jsonError("Failed to update housekeeping record", 500);
    }
  }

  return jsonError("Method not allowed", 405);
};

export const config: Config = {
  path: "/api/housekeeping",
};
