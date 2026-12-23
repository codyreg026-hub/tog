import assert from "node:assert/strict";
import test from "node:test";
import { createAuditCsv } from "../lib/audit-export";
import {
  buildAuditLogWhere,
  FINANCIAL_AUDIT_ACTIONS,
  parseAuditLogFilters,
} from "../lib/audit-log-filters";

test("audit filters validate calendar dates and ordering", () => {
  assert.equal(
    parseAuditLogFilters({ from: "2026-12-01", to: "2026-12-15" }).success,
    true,
  );
  assert.equal(
    parseAuditLogFilters({ from: "2026-02-30" }).success,
    false,
  );
  assert.equal(
    parseAuditLogFilters({ from: "2026-12-16", to: "2026-12-15" }).success,
    false,
  );
});

test("L3 audit query is restricted to financial actions while L4 may query all logs", () => {
  const filters = {
    action: "REFUND",
    targetEntity: "Refund",
    actorId: "finance-1",
    from: "",
    to: "",
  };
  const l3Where = buildAuditLogWhere("OPERATIONS_MANAGER", filters);
  assert.deepEqual(l3Where.action, {
    in: [...FINANCIAL_AUDIT_ACTIONS],
    contains: "REFUND",
  });
  assert.deepEqual(l3Where.targetEntity, { contains: "Refund" });
  assert.equal(l3Where.actorId, "finance-1");

  const l4Where = buildAuditLogWhere("SUPER_ADMIN", filters);
  assert.deepEqual(l4Where.action, { contains: "REFUND" });
});

test("audit CSV quotes data and neutralizes spreadsheet formulas", () => {
  const csv = createAuditCsv([
    {
      createdAt: new Date("2026-12-15T10:00:00.000Z"),
      actorId: "actor-1",
      actorRole: "SUPER_ADMIN",
      actorName: '=HYPERLINK("https://example.invalid")',
      action: "ORDER_REFUND_APPROVED",
      targetEntity: "Refund",
      targetId: "refund-1",
      metadata: { before: "PENDING_APPROVAL", after: "APPROVED" },
    },
  ]);
  assert.match(csv, /"'=HYPERLINK\(""https:\/\/example\.invalid""\)"/);
  assert.match(csv, /"ORDER_REFUND_APPROVED"/);
  assert.match(csv, /""before"":""PENDING_APPROVAL""/);
});
