import "server-only";

import { forbidden, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  isUserRole,
  getNoAdminCapabilities,
  resolveAdminCapabilities,
  ROLE_RANKS,
} from "@/lib/roles";
import type {
  AdminCapabilities,
  AdminCapability,
  RoleLevel,
  UserRole,
} from "@/lib/roles";

export {
  canCreateManagedUser,
  canResetStaffPassword,
  canManageUser,
  hasMinRole,
  isUserRole,
  ROLE_RANKS,
} from "@/lib/roles";
export type { RoleLevel, UserRole } from "@/lib/roles";
export type { AdminCapabilities, AdminCapability } from "@/lib/roles";

export class RoleAuthorizationError extends Error {
  constructor(
    message: string,
    public readonly status: 401 | 403,
  ) {
    super(message);
    this.name = "RoleAuthorizationError";
  }
}

export async function requireRoleLevel(minLevel: RoleLevel | UserRole) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    throw new RoleAuthorizationError("Authentication required.", 401);
  }
  const { user } = currentUser;
  if (user.isActive !== true) {
    throw new RoleAuthorizationError("Active account required.", 403);
  }

  const requiredLevel =
    typeof minLevel === "number" ? minLevel : ROLE_RANKS[minLevel];
  if (!isUserRole(user.role) || ROLE_RANKS[user.role] < requiredLevel) {
    throw new RoleAuthorizationError("Insufficient role level.", 403);
  }

  return {
    ...user,
    role: user.role,
    isActive: user.isActive,
  };
}

export async function requirePageRoleLevel(
  minLevel: RoleLevel | UserRole,
) {
  try {
    return await requireRoleLevel(minLevel);
  } catch (error: unknown) {
    if (!(error instanceof RoleAuthorizationError)) {
      throw error;
    }
    if (error.status === 401) {
      redirect("/login");
    }
    forbidden();
  }
}

export async function getAdminCapabilitiesForUser(
  userId: string,
  role: UserRole,
): Promise<AdminCapabilities> {
  if (role === "SUPER_ADMIN") {
    return resolveAdminCapabilities(role);
  }
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      role: true,
      customRoleId: true,
      customRole: {
        select: {
          baseRole: true,
          isActive: true,
          permissionsJson: true,
        },
      },
    },
  });
  if (
    !user ||
    user.role !== role ||
    user.customRoleId === null
  ) {
    return resolveAdminCapabilities(role);
  }
  if (
    !user.customRole?.isActive ||
    user.customRole.baseRole !== role
  ) {
    return getNoAdminCapabilities();
  }
  return resolveAdminCapabilities(role, user.customRole.permissionsJson);
}

export async function requireAdminCapability(capability: AdminCapability) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    throw new RoleAuthorizationError("Authentication required.", 401);
  }
  const { user } = currentUser;
  if (!user.isActive) {
    throw new RoleAuthorizationError("Active account required.", 403);
  }
  if (!isUserRole(user.role) || user.role === "CUSTOMER") {
    throw new RoleAuthorizationError("Insufficient role level.", 403);
  }
  const capabilities = await getAdminCapabilitiesForUser(user.id, user.role);
  if (!capabilities[capability]) {
    throw new RoleAuthorizationError("This account does not have this permission.", 403);
  }
  return { ...user, role: user.role, capabilities };
}

export async function requirePageCapability(capability: AdminCapability) {
  try {
    return await requireAdminCapability(capability);
  } catch (error: unknown) {
    if (!(error instanceof RoleAuthorizationError)) {
      throw error;
    }
    if (error.status === 401) {
      redirect("/login");
    }
    forbidden();
  }
}
