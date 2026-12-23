import assert from "node:assert/strict";
import test from "node:test";
import {
  canCreateManagedUser,
  canManageUser,
  getAuthorityTierLabel,
  getDefaultAdminCapabilities,
  getDefaultRoleTitle,
  hasMinRole,
  isUserRole,
  resolveAdminCapabilities,
  ROLE_RANKS,
  type UserRole,
} from "../lib/roles";

const roles = Object.keys(ROLE_RANKS) as UserRole[];

test("built-in job titles are distinct from authority tier labels", () => {
  assert.deepEqual(
    roles.map((role) => getDefaultRoleTitle(role)),
    ["Customer", "Technician", "Sales Agent", "Operations Manager", "Super Admin"],
  );
  assert.deepEqual(
    roles.map((role) => getAuthorityTierLabel(role)),
    [
      "L0 · Customer Portal",
      "L1 · Field Execution",
      "L2 · Desk & Commercial Operations",
      "L3 · Department Management",
      "L4 · System Administration",
    ],
  );
});

test("role ranks and minimum-role checks cover levels zero through four", () => {
  assert.deepEqual(
    roles.map((role) => ROLE_RANKS[role]),
    [0, 1, 2, 3, 4],
  );

  for (const actor of roles) {
    for (const minimum of roles) {
      assert.equal(
        hasMinRole(actor, minimum),
        ROLE_RANKS[actor] >= ROLE_RANKS[minimum],
        `${actor} against minimum ${minimum}`,
      );
    }
  }

  assert.equal(isUserRole("SUPER_ADMIN"), true);
  assert.equal(isUserRole("UNKNOWN"), false);
  assert.equal(isUserRole(null), false);
});

test("users can only manage strictly lower-ranked roles", () => {
  for (const actor of roles) {
    for (const target of roles) {
      assert.equal(
        canManageUser(actor, target),
        ROLE_RANKS[actor] > ROLE_RANKS[target],
        `${actor} managing ${target}`,
      );
    }
  }
});

test("managed account creation enforces customer and staff role boundaries", () => {
  const nonSuperAdminRoles: UserRole[] = [
    "CUSTOMER",
    "TECHNICIAN",
    "SALES_AGENT",
    "OPERATIONS_MANAGER",
  ];

  assert.equal(canCreateManagedUser("SALES_AGENT", "CUSTOMER"), true);
  assert.equal(canCreateManagedUser("OPERATIONS_MANAGER", "CUSTOMER"), true);
  assert.equal(canCreateManagedUser("TECHNICIAN", "CUSTOMER"), false);
  assert.equal(canCreateManagedUser("CUSTOMER", "CUSTOMER"), false);

  for (const role of nonSuperAdminRoles) {
    assert.equal(canCreateManagedUser("SUPER_ADMIN", role), true);
  }
  assert.equal(canCreateManagedUser("SUPER_ADMIN", "SUPER_ADMIN"), false);
  assert.equal(canCreateManagedUser("SALES_AGENT", "TECHNICIAN"), false);
  assert.equal(canCreateManagedUser("OPERATIONS_MANAGER", "SALES_AGENT"), false);
});

test("custom role capabilities default from the built-in staff tier", () => {
  const technician = getDefaultAdminCapabilities("TECHNICIAN");
  assert.equal(technician.dispatch, true);
  assert.equal(technician.orders, false);
  assert.equal(technician.refunds, false);

  const sales = getDefaultAdminCapabilities("SALES_AGENT");
  assert.equal(sales.orders, true);
  assert.equal(sales.surveys, true);
  assert.equal(sales.quotes, true);
  assert.equal(sales.catalog, false);

  const operations = getDefaultAdminCapabilities("OPERATIONS_MANAGER");
  assert.equal(operations.refunds, true);
  assert.equal(operations.settings, true);
});

test("custom role permissions override built-in defaults with safe fallback", () => {
  const customTechnician = resolveAdminCapabilities(
    "TECHNICIAN",
    JSON.stringify({ dispatch: false, quotes: true }),
  );
  assert.equal(customTechnician.dispatch, false);
  assert.equal(customTechnician.quotes, true);
  assert.equal(customTechnician.orders, false);

  const malformed = resolveAdminCapabilities("SALES_AGENT", "{invalid");
  assert.deepEqual(malformed, getDefaultAdminCapabilities("SALES_AGENT"));
  const invalidShape = resolveAdminCapabilities("SALES_AGENT", "[]");
  assert.deepEqual(invalidShape, getDefaultAdminCapabilities("SALES_AGENT"));
});

test("custom role permissions cannot reduce or alter Super Admin access", () => {
  const superAdmin = resolveAdminCapabilities(
    "SUPER_ADMIN",
    JSON.stringify({
      dispatch: false,
      orders: false,
      refunds: false,
      surveys: false,
      quotes: false,
      catalog: false,
      projects: false,
      blog: false,
      settings: false,
    }),
  );
  assert.deepEqual(
    Object.values(superAdmin),
    Array.from({ length: 9 }, () => true),
  );
});
