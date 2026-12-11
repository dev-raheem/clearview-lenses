import { db, type Tx } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";

export type AuditEntry = {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  /** Never include prescription values, card data or secrets. */
  metadata?: Prisma.InputJsonValue;
  ipAddress?: string | null;
};

export async function audit(entry: AuditEntry, tx?: Tx): Promise<void> {
  const client = tx ?? db;
  try {
    await client.auditLog.create({
      data: {
        actorId: entry.actorId ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        metadata: entry.metadata,
        ipAddress: entry.ipAddress ?? null,
      },
    });
  } catch (error) {
    if (tx) throw error;
    console.error("[audit] failed to write audit log", entry.action, error instanceof Error ? error.message : error);
  }
}
