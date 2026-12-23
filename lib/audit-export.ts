import type { UserRole } from "@/lib/roles";
import { csvRow } from "@/lib/csv";

export type AuditCsvRow = {
  createdAt: Date;
  actorId: string;
  actorRole: UserRole;
  actorName: string;
  action: string;
  targetEntity: string;
  targetId: string;
  metadata: unknown;
};

export function createAuditCsv(rows: readonly AuditCsvRow[]): string {
  const columns = [
    "timestamp",
    "actor_id",
    "actor_role",
    "actor_name",
    "action",
    "target_entity",
    "target_id",
    "metadata_json",
  ];
  const records = rows.map((row) => [
    row.createdAt.toISOString(),
    row.actorId,
    row.actorRole,
    row.actorName,
    row.action,
    row.targetEntity,
    row.targetId,
    row.metadata === null ? "" : JSON.stringify(row.metadata),
  ]);
  return [columns, ...records].map(csvRow).join("\r\n");
}
