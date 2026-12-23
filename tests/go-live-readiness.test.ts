import assert from "node:assert/strict";
import test from "node:test";
import {
  createGoLiveSignOffAuditEntry,
  evaluateGoLiveReadiness,
  GoLiveSignOffError,
  isEmailDeliveryConfigured,
  REQUIRED_READINESS_DRILLS,
  type ReadinessSettings,
} from "../lib/go-live-readiness";

const readySettings: ReadinessSettings = {
  companyName: "Olivian Group",
  salesPhone: "+254712345678",
  supportPhone: "0712345678",
  supportEmail: "support@olivian.co.ke",
  mpesaPaybillOrTill: "Paybill 123456 · Account Order Number",
  companyKraPin: "A123456789B",
  epraLicenseNumber: "EPRA/LIC/12345",
  vatEnabled: true,
  vatPricingMode: "TAX_EXCLUSIVE",
  standardVatRateBps: 1600,
};

const checkedAt = new Date("2026-12-16T04:30:00.000Z");
const latestAuditAt = new Date("2026-12-15T10:00:00.000Z");

function getReadySnapshot() {
  return evaluateGoLiveReadiness({
    settings: readySettings,
    activeSuperAdminCount: 1,
    latestAuditAt,
    emailDeliveryConfigured: true,
    checkedAt,
  });
}

test("readiness evaluator passes configured commercial, tax, admin, and audit checks", () => {
  const snapshot = getReadySnapshot();
  assert.equal(snapshot.checks.every((item) => item.passed), true);
  assert.equal(snapshot.checks.length, 8);
  assert.equal(snapshot.checkedAt, checkedAt.toISOString());
});

test("readiness evaluator identifies placeholder identity and missing operational controls", () => {
  const snapshot = evaluateGoLiveReadiness({
    settings: {
      ...readySettings,
      salesPhone: "+254700000000",
      supportEmail: "info@example.com",
      mpesaPaybillOrTill: "Paybill YOUR COMPANY",
      companyKraPin: null,
      vatPricingMode: "UNCONFIGURED",
    },
    activeSuperAdminCount: 0,
    latestAuditAt: null,
    emailDeliveryConfigured: false,
    checkedAt,
  });
  const failedIds = snapshot.checks
    .filter((item) => !item.passed)
    .map((item) => item.id);

  assert.deepEqual(failedIds, [
    "commercial-identity",
    "payment-display",
    "kra-pin",
    "transactional-email",
    "vat-configuration",
    "active-super-admin",
    "recent-audit",
  ]);
});

test("go-live sign-off is L4-only and requires all checks and all drills", () => {
  const readiness = getReadySnapshot();
  const completedDrillIds = REQUIRED_READINESS_DRILLS.map((drill) => drill.id);
  const commonInput = {
    actorId: "admin-1",
    notes: "All staging scenarios passed; evidence is attached to change record CHG-482.",
    completedDrillIds,
    readiness,
  };

  assert.throws(
    () =>
      createGoLiveSignOffAuditEntry({
        ...commonInput,
        actorRole: "OPERATIONS_MANAGER",
      }),
    GoLiveSignOffError,
  );
  assert.throws(
    () =>
      createGoLiveSignOffAuditEntry({
        ...commonInput,
        actorRole: "SUPER_ADMIN",
        completedDrillIds: completedDrillIds.slice(1),
      }),
    /every required role-based operational drill/,
  );
  assert.throws(
    () =>
      createGoLiveSignOffAuditEntry({
        ...commonInput,
        actorRole: "SUPER_ADMIN",
        readiness: {
          ...readiness,
          checks: readiness.checks.map((item) =>
            item.id === "recent-audit" ? { ...item, passed: false } : item,
          ),
        },
      }),
    /All live readiness checks must pass/,
  );
});

test("L4 sign-off audit entry includes notes, passed checks, and drill snapshot", () => {
  const readiness = getReadySnapshot();
  const entry = createGoLiveSignOffAuditEntry({
    actorId: "admin-1",
    actorRole: "SUPER_ADMIN",
    notes: "All staging scenarios passed; evidence is attached to change record CHG-482.",
    completedDrillIds: REQUIRED_READINESS_DRILLS.map((drill) => drill.id),
    readiness,
  });

  assert.equal(entry.action, "GO_LIVE_READINESS_SIGNED_OFF");
  assert.equal(entry.targetEntity, "GoLiveReadiness");
  assert.equal(entry.targetId, "production");
  assert.equal(entry.actorId, "admin-1");
  assert.equal(entry.actorRole, "SUPER_ADMIN");
  assert.deepEqual(entry.metadata.completedDrillIds, [
    ...REQUIRED_READINESS_DRILLS.map((drill) => drill.id),
  ]);
  assert.equal(entry.metadata.notes, "All staging scenarios passed; evidence is attached to change record CHG-482.");
  assert.equal(entry.metadata.checks.length, 8);
});

test("email readiness checks configuration without exposing credentials", () => {
  assert.equal(
    isEmailDeliveryConfigured(
      "re_live_key",
      "Olivian Group <orders@olivian.co.ke>",
    ),
    true,
  );
  assert.equal(isEmailDeliveryConfigured("", "orders@olivian.co.ke"), false);
  assert.equal(
    isEmailDeliveryConfigured("re_live_key", "orders@example.com"),
    false,
  );
  assert.equal(
    isEmailDeliveryConfigured("your-resend-key", "orders@olivian.co.ke"),
    false,
  );

  const snapshot = evaluateGoLiveReadiness({
    settings: readySettings,
    activeSuperAdminCount: 1,
    latestAuditAt,
    emailDeliveryConfigured: false,
    checkedAt,
  });
  const emailCheck = snapshot.checks.find(
    (item) => item.id === "transactional-email",
  );
  assert.equal(emailCheck?.passed, false);
  assert.match(emailCheck?.detail ?? "", /RESEND_API_KEY/);
  assert.doesNotMatch(emailCheck?.detail ?? "", /re_live_key/);
});
