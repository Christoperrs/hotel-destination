import type { Config, Context } from "@netlify/functions";
import { db, withTransaction } from "./_lib/db.mts";
import { createSession, hashPassword, requireAuth } from "./_lib/auth.mts";
import { mapProperty } from "./_lib/tenant.mts";
import { logAudit } from "./_lib/audit.mts";
import {
  getClientIp,
  jsonError,
  jsonResponse,
  parseJsonBody,
  publicCachedJson,
  safePurgeTags,
} from "./_lib/http.mts";
import { createTenantSchema, updateTenantSchema } from "./_lib/validation.mts";

const PLAN_QUOTAS = {
  starter: { maxRoomUnits: 15, maxStaff: 5 },
  professional: { maxRoomUnits: 60, maxStaff: 20 },
  enterprise: { maxRoomUnits: 500, maxStaff: 100 },
} as const;

export default async (req: Request, context: Context) => {
  const url = new URL(req.url);

  if (req.method === "GET") {
    try {
      if (url.searchParams.get("list") === "true") {
        const user = await requireAuth(req, context);
        if (user.role !== "super_admin") {
          return jsonError("Forbidden: Super Admin access required", 403);
        }

        const rows = await db.sql`
          SELECT
            p.*,
            (SELECT COUNT(*)::int FROM room_units ru WHERE ru.property_id = p.id) AS unit_count,
            (SELECT COUNT(*)::int FROM users u WHERE u.property_id = p.id AND u.role != 'guest') AS staff_count,
            (SELECT COUNT(*)::int FROM bookings b WHERE b.property_id = p.id) AS booking_count,
            (SELECT COALESCE(SUM(pay.amount), 0)::numeric FROM payments pay WHERE pay.property_id = p.id AND pay.status = 'paid') AS revenue
          FROM properties p
          ORDER BY p.id ASC
        `;

        return jsonResponse(
          rows.map((r: any) => ({
            ...mapProperty(r),
            unitCount: Number(r.unit_count || 0),
            staffCount: Number(r.staff_count || 0),
            bookingCount: Number(r.booking_count || 0),
            revenue: Number(r.revenue || 0),
          }))
        );
      }

      const slug = (
        url.searchParams.get("slug") ||
        req.headers.get("x-property-slug") ||
        "luxestay"
      )
        .trim()
        .toLowerCase();

      const [row] = await db.sql`
        SELECT
          id, slug, name, plan, subscription_status, currency, tax_rate,
          timezone, contact_email, contact_phone, address, brand_color, created_at
        FROM properties
        WHERE LOWER(slug) = ${slug}
        LIMIT 1
      `;

      if (!row) {
        return jsonError("Hotel property not found", 404);
      }

      return publicCachedJson(
        {
          id: Number(row.id),
          slug: row.slug,
          name: row.name,
          plan: row.plan,
          subscriptionStatus: row.subscription_status,
          currency: row.currency,
          taxRate: Number(row.tax_rate),
          timezone: row.timezone,
          contactEmail: row.contact_email,
          contactPhone: row.contact_phone || "",
          address: row.address || "",
          brandColor: row.brand_color || "#db8619",
          createdAt: row.created_at,
        },
        { tags: [`tenant-${row.slug}`], varyQuery: ["slug"], ttl: 120, swr: 600 }
      );
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("GET /api/tenants error:", err);
      return jsonError("Failed to fetch tenant data", 500);
    }
  }

  if (req.method === "POST") {
    try {
      const body = await parseJsonBody(req, createTenantSchema);
      const ipAddress = getClientIp(req, context);
      const quotas = PLAN_QUOTAS[body.plan];
      const passwordHash = await hashPassword(body.adminPassword);

      const result = await withTransaction(async (tx) => {
        const slugCheck = await tx.query(
          `SELECT id FROM properties WHERE LOWER(slug) = $1 LIMIT 1`,
          [body.slug]
        );
        if (slugCheck.rows.length > 0) {
          throw jsonError("This workspace slug is already taken", 409);
        }

        const emailCheck = await tx.query(
          `SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1`,
          [body.adminEmail.toLowerCase()]
        );
        if (emailCheck.rows.length > 0) {
          throw jsonError("An account with this email already exists", 409);
        }

        const propRes = await tx.query(
          `INSERT INTO properties (
            slug, name, plan, subscription_status, max_room_units, max_staff,
            currency, tax_rate, timezone, contact_email, contact_phone, address,
            trial_ends_at
          ) VALUES ($1, $2, $3, 'trial', $4, $5, $6, 0.1200, $7, $8, $9, $10, NOW() + INTERVAL '14 days')
          RETURNING *`,
          [
            body.slug,
            body.hotelName,
            body.plan,
            quotas.maxRoomUnits,
            quotas.maxStaff,
            body.currency,
            body.timezone,
            body.adminEmail.toLowerCase(),
            body.contactPhone || "",
            body.address || "",
          ]
        );
        const prop = propRes.rows[0];

        await tx.query(
          `INSERT INTO property_settings (property_id, key, value)
           VALUES
             ($1, 'general', $2::jsonb),
             ($1, 'booking', '{"checkInTime":"15:00","checkOutTime":"11:00","minAdvanceBooking":"1","maxAdvanceBooking":"365","cancellationPeriod":"48"}'::jsonb),
             ($1, 'notifications', '{"emailNotifications":true,"smsNotifications":false,"bookingConfirmations":true,"cancellationNotices":true}'::jsonb)`,
          [
            prop.id,
            JSON.stringify({
              hotelName: body.hotelName,
              email: body.adminEmail.toLowerCase(),
              phone: body.contactPhone || "",
              address: body.address || "",
              timezone: body.timezone,
              currency: body.currency,
            }),
          ]
        );

        // Seed 2 starter room types & 4 physical units
        const r1 = await tx.query(
          `INSERT INTO rooms (property_id, name, type, description, short_description, price, capacity, size, beds, images, amenities, featured, available)
           VALUES ($1, 'Standard Deluxe Room', 'bedroom', 'Bright modern room with king bed, workspace, and rainfall shower.', 'Comfortable deluxe room with city views', 199, 2, 32, '1 King Bed', '["https://images.pexels.com/photos/164595/pexels-photo-164595.jpeg?auto=compress&cs=tinysrgb&w=1200"]'::jsonb, '["wifi","tv","aircon","workspace"]'::jsonb, true, true)
           RETURNING id`,
          [prop.id]
        );
        const r2 = await tx.query(
          `INSERT INTO rooms (property_id, name, type, description, short_description, price, capacity, size, beds, images, amenities, featured, available)
           VALUES ($1, 'Executive Suite', 'suite', 'Spacious suite featuring separate living room, minibar, and panoramic window.', 'Refined suite with lounge area', 399, 3, 60, '1 King Bed + Sofa Bed', '["https://images.pexels.com/photos/276671/pexels-photo-276671.jpeg?auto=compress&cs=tinysrgb&w=1200"]'::jsonb, '["wifi","tv","minibar","aircon","bathtub","coffeemachine"]'::jsonb, true, true)
           RETURNING id`,
          [prop.id]
        );

        await tx.query(
          `INSERT INTO room_units (property_id, room_id, unit_number, floor, housekeeping_status)
           VALUES
             ($1, $2, '101', 1, 'clean'),
             ($1, $2, '102', 1, 'clean'),
             ($1, $3, '201', 2, 'inspected'),
             ($1, $3, '202', 2, 'clean')`,
          [prop.id, r1.rows[0].id, r2.rows[0].id]
        );

        const userRes = await tx.query(
          `INSERT INTO users (property_id, email, password_hash, first_name, last_name, phone, role, is_active, last_login_at)
           VALUES ($1, $2, $3, $4, $5, $6, 'property_admin', TRUE, NOW())
           RETURNING id, email, first_name, last_name, phone, role, created_at`,
          [
            prop.id,
            body.adminEmail.toLowerCase(),
            passwordHash,
            body.adminFirstName,
            body.adminLastName,
            body.contactPhone || null,
          ]
        );
        const admin = userRes.rows[0];

        await logAudit(
          {
            propertyId: Number(prop.id),
            actorEmail: admin.email,
            actorRole: "property_admin",
            action: "tenant.created",
            entityType: "property",
            entityId: prop.id,
            ipAddress,
            metadata: { slug: body.slug, plan: body.plan },
          },
          tx
        );

        return { prop, admin };
      });

      await createSession(
        {
          id: Number(result.admin.id),
          email: result.admin.email,
          firstName: result.admin.first_name,
          lastName: result.admin.last_name,
          role: "property_admin",
          propertyId: Number(result.prop.id),
        },
        req,
        context
      );

      await safePurgeTags([`tenant-${result.prop.slug}`]);

      return jsonResponse(
        {
          property: mapProperty(result.prop),
          user: {
            id: String(result.admin.id),
            email: result.admin.email,
            firstName: result.admin.first_name,
            lastName: result.admin.last_name,
            phone: result.admin.phone || "",
            role: result.admin.role,
            propertyId: Number(result.prop.id),
            propertySlug: result.prop.slug,
            createdAt: result.admin.created_at,
          },
        },
        201
      );
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("POST /api/tenants error:", err);
      return jsonError("Failed to create hotel workspace", 500);
    }
  }

  if (req.method === "PATCH") {
    try {
      const user = await requireAuth(req, context);
      const body = await parseJsonBody(req, updateTenantSchema);
      const isSuperAdmin = user.role === "super_admin";
      const isPropertyAdmin = user.role === "property_admin" || user.role === "admin";

      if (!isSuperAdmin && !isPropertyAdmin) {
        return jsonError("Forbidden: Admin access required", 403);
      }

      const targetId = isSuperAdmin && body.id ? body.id : user.propertyId;
      const [existing] = await db.sql`
        SELECT * FROM properties WHERE id = ${targetId} LIMIT 1
      `;
      if (!existing) {
        return jsonError("Property not found", 404);
      }

      const nextPlan = isSuperAdmin ? body.plan ?? existing.plan : existing.plan;
      const nextStatus = isSuperAdmin
        ? body.subscriptionStatus ?? existing.subscription_status
        : existing.subscription_status;
      const nextMaxUnits = isSuperAdmin
        ? body.maxRoomUnits ?? Number(existing.max_room_units)
        : Number(existing.max_room_units);
      const nextMaxStaff = isSuperAdmin
        ? body.maxStaff ?? Number(existing.max_staff)
        : Number(existing.max_staff);

      const [updated] = await db.sql`
        UPDATE properties
        SET
          name = ${body.name ?? existing.name},
          plan = ${nextPlan},
          subscription_status = ${nextStatus},
          max_room_units = ${nextMaxUnits},
          max_staff = ${nextMaxStaff},
          currency = ${body.currency ?? existing.currency},
          tax_rate = ${body.taxRate != null ? body.taxRate : Number(existing.tax_rate)},
          timezone = ${body.timezone ?? existing.timezone},
          contact_email = ${body.contactEmail ?? existing.contact_email},
          contact_phone = ${body.contactPhone !== undefined ? body.contactPhone : existing.contact_phone},
          address = ${body.address !== undefined ? body.address : existing.address},
          brand_color = ${body.brandColor ?? existing.brand_color}
        WHERE id = ${targetId}
        RETURNING *
      `;

      await logAudit({
        propertyId: Number(targetId),
        actor: user,
        action: "tenant.updated",
        entityType: "property",
        entityId: targetId,
        ipAddress: getClientIp(req, context),
        metadata: { plan: nextPlan, subscriptionStatus: nextStatus },
      });

      await safePurgeTags([`tenant-${updated.slug}`]);
      return jsonResponse(mapProperty(updated));
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("PATCH /api/tenants error:", err);
      return jsonError("Failed to update property", 500);
    }
  }

  return jsonError("Method not allowed", 405);
};

export const config: Config = {
  path: "/api/tenants",
  rateLimit: {
    action: "rate_limit",
    aggregateBy: "ip",
    windowSize: 60,
    windowLimit: 20,
  },
};
