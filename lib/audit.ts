import "server-only";

import type { Prisma, UserRole } from "@prisma/client";

export type AuditLogEntry = {
  actorId: string;
  actorRole: UserRole;
  action: string;
  targetEntity: string;
  targetId: string;
  metadata?: Prisma.InputJsonValue;
};

export async function writeAuditLog(
  tx: Prisma.TransactionClient,
  entry: AuditLogEntry,
): Promise<void> {
  await tx.adminAuditLog.create({
    data: {
      actorId: entry.actorId,
      actorRole: entry.actorRole,
      action: entry.action,
      targetEntity: entry.targetEntity,
      targetId: entry.targetId,
      ...(entry.metadata === undefined ? {} : { metadata: entry.metadata }),
    },
  });
}
