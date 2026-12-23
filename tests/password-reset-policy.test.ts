import assert from "node:assert/strict";
import test from "node:test";
import { canResetStaffPassword } from "../lib/roles";
import { isEligibleCustomerPasswordReset } from "../lib/password-reset-policy";

test("self-service reset is limited to active customer accounts", () => {
  assert.equal(
    isEligibleCustomerPasswordReset({ role: "CUSTOMER", isActive: true }),
    true,
  );
  assert.equal(
    isEligibleCustomerPasswordReset({ role: "CUSTOMER", isActive: false }),
    false,
  );

  for (const role of [
    "TECHNICIAN",
    "SALES_AGENT",
    "OPERATIONS_MANAGER",
    "SUPER_ADMIN",
  ] as const) {
    assert.equal(
      isEligibleCustomerPasswordReset({ role, isActive: true }),
      false,
      `${role} must not use customer self-service reset`,
    );
  }
  assert.equal(isEligibleCustomerPasswordReset(null), false);
});

test("only a Super Admin may reset a different lower-ranked staff account", () => {
  assert.equal(
    canResetStaffPassword("super-1", "SUPER_ADMIN", "tech-1", "TECHNICIAN"),
    true,
  );
  assert.equal(
    canResetStaffPassword("super-1", "SUPER_ADMIN", "sales-1", "SALES_AGENT"),
    true,
  );
  assert.equal(
    canResetStaffPassword("super-1", "SUPER_ADMIN", "ops-1", "OPERATIONS_MANAGER"),
    true,
  );
  assert.equal(
    canResetStaffPassword("super-1", "SUPER_ADMIN", "customer-1", "CUSTOMER"),
    false,
  );
  assert.equal(
    canResetStaffPassword("super-1", "SUPER_ADMIN", "super-2", "SUPER_ADMIN"),
    false,
  );
  assert.equal(
    canResetStaffPassword("super-1", "SUPER_ADMIN", "super-1", "SUPER_ADMIN"),
    false,
  );
  assert.equal(
    canResetStaffPassword("ops-1", "OPERATIONS_MANAGER", "sales-1", "SALES_AGENT"),
    false,
  );
});
