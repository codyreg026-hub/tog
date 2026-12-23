import assert from "node:assert/strict";
import test from "node:test";
import { installationRecordInputSchema } from "../lib/installation-records";

const validInput = {
  commissioningStatus: "NOT_STARTED",
  commissionedAt: "",
  handedOverAt: "",
  warrantyStartAt: "",
  warrantyEndAt: "",
  warrantyNotes: "",
  handoverNotes: "",
  inverterSerials: "  INV-001  \nINV-002\n",
  batterySerials: "BAT-001",
  panelSerials: "PV-001\nPV-002",
};

test("installation records normalize equipment serials into typed records", () => {
  const parsed = installationRecordInputSchema.safeParse(validInput);
  assert.equal(parsed.success, true);
  if (!parsed.success) {
    return;
  }
  assert.deepEqual(parsed.data.equipmentSerials, [
    { equipmentType: "INVERTER", serialNumber: "INV-001" },
    { equipmentType: "INVERTER", serialNumber: "INV-002" },
    { equipmentType: "BATTERY", serialNumber: "BAT-001" },
    { equipmentType: "SOLAR_PANEL", serialNumber: "PV-001" },
    { equipmentType: "SOLAR_PANEL", serialNumber: "PV-002" },
  ]);
});

test("commissioning and handover statuses require their completion dates", () => {
  assert.equal(
    installationRecordInputSchema.safeParse({
      ...validInput,
      commissioningStatus: "COMMISSIONED",
    }).success,
    false,
  );
  assert.equal(
    installationRecordInputSchema.safeParse({
      ...validInput,
      commissioningStatus: "HANDED_OVER",
      commissionedAt: "2026-12-10",
    }).success,
    false,
  );
  const handedOver = installationRecordInputSchema.safeParse({
    ...validInput,
    commissioningStatus: "HANDED_OVER",
    commissionedAt: "2026-12-10",
    handedOverAt: "2026-12-11",
  });
  assert.equal(handedOver.success, true);
});

test("warranty dates and serial identifiers are validated", () => {
  assert.equal(
    installationRecordInputSchema.safeParse({
      ...validInput,
      warrantyStartAt: "2026-12-15",
      warrantyEndAt: "2026-12-14",
    }).success,
    false,
  );
  assert.equal(
    installationRecordInputSchema.safeParse({
      ...validInput,
      inverterSerials: "DUP-1",
      panelSerials: "dup-1",
    }).success,
    false,
  );
  assert.equal(
    installationRecordInputSchema.safeParse({
      ...validInput,
      inverterSerials: "bad-date",
      commissioningStatus: "COMMISSIONED",
    }).success,
    false,
  );
});
