import { db, type TxClient } from "./db.mts";
import type { AuthUser } from "./auth.mts";

export interface AuditEntry {
  propertyId: number;
  actor?: AuthUser | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  ipAddress?: string | null;
  metadata?: Record<string, unknown>;
}

export async function logAudit(
  entry: AuditEntry,
  txClient?: TxClient
): Promise<void> {
  const actorUserId = entry.actor?.id ?? null;
  const actorEmail = entry.actor?.email ?? entry.actorEmail ?? null;
  const actorRole = entry.actor?.role ?? entry.actorRole ?? null;
  const entityId = entry.entityId != null ? String(entry.entityId) : null;
  const metadataJson = JSON.stringify(entry.metadata ?? {});

  try {
    if (txClient) {
      await txClient.query(
        `INSERT INTO audit_logs (
          property_id, actor_user_id, actor_email, actor_role,
          action, entity_type, entity_id, ip_address, metadata
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)`,
        [
          entry.propertyId,
          actorUserId,
          actorEmail,
          actorRole,
          entry.action,
          entry.entityType,
          entityId,
          entry.ipAddress ?? null,
          metadataJson,
        ]
      );
    } else {
      await db.sql`
        INSERT INTO audit_logs (
          property_id, actor_user_id, actor_email, actor_role,
          action, entity_type, entity_id, ip_address, metadata
        ) VALUES (
          ${entry.propertyId},
          ${actorUserId},
          ${actorEmail},
          ${actorRole},
          ${entry.action},
          ${entry.entityType},
          ${entityId},
          ${entry.ipAddress ?? null},
          ${metadataJson}::jsonb
        )
      `;
    }
  } catch (err) {
    // Do not break user flows on non-critical audit write issues outside transactions
    if (txClient) throw err;
    console.error("Audit log error:", err);
  }
}
