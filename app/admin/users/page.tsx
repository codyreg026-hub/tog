import { ShieldCheck } from "lucide-react";
import { UsersRolesWorkspace } from "@/components/admin/UsersRolesWorkspace";
import { prisma } from "@/lib/prisma";
import { requirePageRoleLevel } from "@/lib/rbac";
import {
  getAuthorityTierLabel,
  resolveAdminCapabilities,
  ROLE_RANKS,
} from "@/lib/roles";
import type { UserRole } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const actor = await requirePageRoleLevel("SALES_AGENT");
  const isSuperAdmin = actor.role === "SUPER_ADMIN";
  const [accounts, roles] = await Promise.all([
    isSuperAdmin
      ? prisma.user.findMany({
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
            customRoleId: true,
            customRole: {
              select: { name: true, isActive: true, baseRole: true },
            },
            isActive: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve([]),
    isSuperAdmin
      ? prisma.customRole.findMany({
          orderBy: [{ isActive: "desc" }, { name: "asc" }],
          select: {
            id: true,
            name: true,
            description: true,
            baseRole: true,
            permissionsJson: true,
            isActive: true,
          },
        })
      : Promise.resolve([]),
  ]);
  if (isSuperAdmin) {
    accounts.sort((left, right) => {
      const rankDifference = ROLE_RANKS[right.role] - ROLE_RANKS[left.role];
      return rankDifference || right.createdAt.getTime() - left.createdAt.getTime();
    });
  }

  const serializedAccounts = accounts.map((account) => ({
    ...account,
    role: account.role as UserRole,
    customRole: account.customRole
      ? {
          ...account.customRole,
          baseRole: account.customRole.baseRole as Exclude<
            UserRole,
            "CUSTOMER" | "SUPER_ADMIN"
          >,
        }
      : null,
    createdAt: account.createdAt.toISOString(),
  }));
  const serializedRoles = roles.map((role) => ({
    id: role.id,
    name: role.name,
    description: role.description,
    baseRole: role.baseRole as Exclude<UserRole, "CUSTOMER" | "SUPER_ADMIN">,
    isActive: role.isActive,
    capabilities: resolveAdminCapabilities(
      role.baseRole as UserRole,
      role.permissionsJson,
    ),
  }));

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-6">
        <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.16em] text-emerald-700">
          <ShieldCheck aria-hidden="true" className="size-4" />
          {isSuperAdmin
            ? getAuthorityTierLabel("SUPER_ADMIN")
            : "Customer account onboarding"}
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
          {isSuperAdmin ? "Staff & Roles" : "Customer Accounts"}
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">
          {isSuperAdmin
            ? "Search accounts, manage staff access, and maintain custom job roles."
            : "Create customer accounts and share initial passwords through a separate secure channel."}
        </p>
      </div>
      <UsersRolesWorkspace
        accounts={serializedAccounts}
        actorId={actor.id}
        actorRole={actor.role as UserRole}
        customRoles={serializedRoles}
        isSuperAdmin={isSuperAdmin}
      />
    </div>
  );
}
