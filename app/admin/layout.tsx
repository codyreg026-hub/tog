import type { ReactNode } from "react";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import {
  getAdminCapabilitiesForUser,
  requirePageRoleLevel,
} from "@/lib/rbac";
import { getDefaultRoleTitle } from "@/lib/roles";
import { prisma } from "@/lib/prisma";
import { getSiteSettings } from "@/lib/site-settings";

export default async function AdminLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const actor = await requirePageRoleLevel("TECHNICIAN");
  const [settings, capabilities, assignedRole] = await Promise.all([
    getSiteSettings(),
    getAdminCapabilitiesForUser(actor.id, actor.role),
    prisma.user.findUnique({
      where: { id: actor.id },
      select: { customRole: { select: { name: true } } },
    }),
  ]);

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col bg-slate-50 lg:flex-row">
      <AdminSidebar
        companyName={settings.companyName}
        logoSubtext={settings.logoSubtext}
        tagline={settings.tagline}
        logoUrl={settings.logoUrl}
        name={actor.name}
        role={actor.role}
        roleTitle={assignedRole?.customRole?.name ?? getDefaultRoleTitle(actor.role)}
        capabilities={capabilities}
      />
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {children}
      </main>
    </div>
  );
}
