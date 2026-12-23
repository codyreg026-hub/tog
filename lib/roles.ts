export const ROLE_RANKS = {
  CUSTOMER: 0,
  TECHNICIAN: 1,
  SALES_AGENT: 2,
  OPERATIONS_MANAGER: 3,
  SUPER_ADMIN: 4,
} as const;

export type UserRole = keyof typeof ROLE_RANKS;
export type RoleLevel = (typeof ROLE_RANKS)[UserRole];

const DEFAULT_ROLE_TITLES: Record<UserRole, string> = {
  CUSTOMER: "Customer",
  TECHNICIAN: "Technician",
  SALES_AGENT: "Sales Agent",
  OPERATIONS_MANAGER: "Operations Manager",
  SUPER_ADMIN: "Super Admin",
};

const AUTHORITY_TIER_LABELS: Record<UserRole, string> = {
  CUSTOMER: "L0 · Customer Portal",
  TECHNICIAN: "L1 · Field Execution",
  SALES_AGENT: "L2 · Desk & Commercial Operations",
  OPERATIONS_MANAGER: "L3 · Department Management",
  SUPER_ADMIN: "L4 · System Administration",
};

export function getDefaultRoleTitle(role: UserRole): string {
  return DEFAULT_ROLE_TITLES[role];
}

export function getAuthorityTierLabel(role: UserRole): string {
  return AUTHORITY_TIER_LABELS[role];
}

export const ADMIN_CAPABILITIES = [
  "dispatch",
  "orders",
  "refunds",
  "surveys",
  "quotes",
  "catalog",
  "projects",
  "blog",
  "settings",
] as const;

export type AdminCapability = (typeof ADMIN_CAPABILITIES)[number];
export type AdminCapabilities = Record<AdminCapability, boolean>;

const ALL_CAPABILITIES: AdminCapabilities = {
  dispatch: true,
  orders: true,
  refunds: true,
  surveys: true,
  quotes: true,
  catalog: true,
  projects: true,
  blog: true,
  settings: true,
};
const NO_CAPABILITIES: AdminCapabilities = {
  dispatch: false,
  orders: false,
  refunds: false,
  surveys: false,
  quotes: false,
  catalog: false,
  projects: false,
  blog: false,
  settings: false,
};

const DEFAULT_CAPABILITIES: Record<
  Exclude<UserRole, "CUSTOMER" | "SUPER_ADMIN">,
  AdminCapabilities
> = {
  TECHNICIAN: {
    dispatch: true,
    orders: false,
    refunds: false,
    surveys: false,
    quotes: false,
    catalog: false,
    projects: false,
    blog: false,
    settings: false,
  },
  SALES_AGENT: {
    dispatch: true,
    orders: true,
    refunds: false,
    surveys: true,
    quotes: true,
    catalog: false,
    projects: false,
    blog: false,
    settings: false,
  },
  OPERATIONS_MANAGER: {
    dispatch: true,
    orders: true,
    refunds: true,
    surveys: true,
    quotes: true,
    catalog: true,
    projects: true,
    blog: true,
    settings: true,
  },
};

export function isUserRole(role: unknown): role is UserRole {
  return typeof role === "string" && Object.hasOwn(ROLE_RANKS, role);
}

export function getDefaultAdminCapabilities(role: UserRole): AdminCapabilities {
  if (role === "SUPER_ADMIN") {
    return { ...ALL_CAPABILITIES };
  }
  if (role === "CUSTOMER") {
    return {
      dispatch: false,
      orders: false,
      refunds: false,
      surveys: false,
      quotes: false,
      catalog: false,
      projects: false,
      blog: false,
      settings: false,
    };
  }
  return { ...DEFAULT_CAPABILITIES[role] };
}

export function getNoAdminCapabilities(): AdminCapabilities {
  return { ...NO_CAPABILITIES };
}

export function resolveAdminCapabilities(
  role: UserRole,
  permissionsJson?: string | null,
): AdminCapabilities {
  const defaults = getDefaultAdminCapabilities(role);
  if (role === "SUPER_ADMIN" || !permissionsJson) {
    return defaults;
  }
  try {
    const parsed: unknown = JSON.parse(permissionsJson);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return defaults;
    }
    const permissions = { ...defaults };
    for (const capability of ADMIN_CAPABILITIES) {
      const value = Reflect.get(parsed, capability);
      if (typeof value === "boolean") {
        permissions[capability] = value;
      }
    }
    return permissions;
  } catch {
    return defaults;
  }
}

export function hasMinRole(userRole: UserRole, minRole: UserRole): boolean {
  return ROLE_RANKS[userRole] >= ROLE_RANKS[minRole];
}

export function canManageUser(
  actorRole: UserRole,
  targetRole: UserRole,
): boolean {
  return ROLE_RANKS[actorRole] > ROLE_RANKS[targetRole];
}

export function canCreateManagedUser(
  actorRole: UserRole,
  targetRole: UserRole,
): boolean {
  if (targetRole === "SUPER_ADMIN") {
    return false;
  }
  if (targetRole === "CUSTOMER") {
    return (
      hasMinRole(actorRole, "SALES_AGENT") &&
      canManageUser(actorRole, targetRole)
    );
  }
  return actorRole === "SUPER_ADMIN" && canManageUser(actorRole, targetRole);
}

export function canResetStaffPassword(
  actorId: string,
  actorRole: UserRole,
  targetId: string,
  targetRole: UserRole,
): boolean {
  return (
    actorRole === "SUPER_ADMIN" &&
    actorId !== targetId &&
    targetRole !== "CUSTOMER" &&
    canManageUser(actorRole, targetRole)
  );
}
