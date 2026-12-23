"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BookOpen,
  ClipboardList,
  ClipboardCheck,
  FileCheck2,
  FileText,
  FolderKanban,
  LayoutDashboard,
  PackageSearch,
  Settings,
  Shield,
  Users,
  X,
  Menu,
} from "lucide-react";
import type { AdminCapabilities, UserRole } from "@/lib/roles";
import {
  getAuthorityTierLabel,
  getDefaultRoleTitle,
  hasMinRole,
} from "@/lib/roles";
import { BrandLogo } from "@/components/layout/BrandLogo";

const navigation = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, minRole: "TECHNICIAN" },
  { href: "/admin/sops", label: "Staff SOPs", icon: BookOpen, minRole: "TECHNICIAN" },
  { href: "/admin/readiness", label: "Go-Live Readiness", icon: ClipboardCheck, minRole: "OPERATIONS_MANAGER" },
  { href: "/admin/field", label: "Field Dispatch", icon: Activity, capability: "dispatch" },
  { href: "/admin/orders", label: "Orders", icon: ClipboardList, capability: "orders" },
  { href: "/admin/surveys", label: "Site Surveys", icon: FileCheck2, capability: "surveys" },
  { href: "/admin/quotes", label: "Custom Quotes", icon: FileText, capability: "quotes" },
  { href: "/admin/catalog", label: "Catalog & Stock", icon: PackageSearch, capability: "catalog" },
  { href: "/admin/projects", label: "Case Studies", icon: FolderKanban, capability: "projects" },
  { href: "/admin/blog", label: "Knowledge Hub", icon: BookOpen, capability: "blog" },
  { href: "/admin/settings", label: "Site Settings", icon: Settings, capability: "settings" },
  { href: "/admin/users", label: "Accounts", icon: Users, minRole: "SALES_AGENT" },
  { href: "/admin/audit", label: "Financial Audit", icon: Shield, minRole: "OPERATIONS_MANAGER", capability: "orders", alsoCapability: "refunds" },
] as const;

function NavigationLinks({
  role,
  capabilities,
  pathname,
  onNavigate,
}: {
  role: UserRole;
  capabilities: AdminCapabilities;
  pathname: string;
  onNavigate: () => void;
}) {
  return (
    <nav aria-label="Admin navigation" className="grid gap-1">
      {navigation
        .filter((item) =>
          "capability" in item
            ? capabilities[item.capability] &&
              (!("alsoCapability" in item) ||
                capabilities[item.alsoCapability]) &&
              (!("minRole" in item) || hasMinRole(role, item.minRole))
            : hasMinRole(role, item.minRole),
        )
        .map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href ||
            (item.href !== "/admin" && pathname.startsWith(`${item.href}/`));
          return (
            <Link
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                active
                  ? "bg-brand text-brand-ink shadow-sm"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
              }`}
              href={item.href}
              key={item.href}
              onClick={onNavigate}
            >
              <Icon aria-hidden="true" className="size-4 shrink-0" />
              {item.label}
            </Link>
          );
        })}
    </nav>
  );
}

export function AdminSidebar({
  name,
  role,
  roleTitle,
  capabilities,
  companyName,
  logoSubtext,
  tagline,
  logoUrl,
}: {
  name: string;
  role: UserRole;
  roleTitle?: string;
  capabilities: AdminCapabilities;
  companyName: string;
  logoSubtext: string;
  tagline: string;
  logoUrl: string | null;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const panel = (
    <div className="flex h-full flex-col bg-white">
      <div className="border-b border-slate-100 px-5 py-5">
        <Link aria-label={`${companyName} admin`} href="/admin">
          <BrandLogo
            companyName={`${companyName} Ops`}
            logoUrl={logoUrl}
            logoSubtext={logoSubtext}
          />
        </Link>
        <p className="mt-2 text-xs leading-5 text-slate-500">{tagline}</p>
        <div className="mt-5 rounded-2xl bg-slate-50 p-3">
          <p className="truncate text-sm font-semibold text-slate-900">{name}</p>
          <p className="mt-0.5 text-xs text-slate-500">
            {roleTitle ?? getDefaultRoleTitle(role)}
          </p>
          <span className="mt-2 inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
            {getAuthorityTierLabel(role)}
          </span>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-3">
        <NavigationLinks
          onNavigate={() => setMobileOpen(false)}
          pathname={pathname}
          role={role}
          capabilities={capabilities}
        />
      </div>
      <div className="border-t border-slate-100 px-5 py-4">
        <Link className="text-xs font-medium text-slate-500 hover:text-brand-ink" href="/">
          ← Return to storefront
        </Link>
      </div>
    </div>
  );

  return (
    <>
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
        {panel}
      </aside>
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
        <BrandLogo
          companyName={`${companyName} Ops`}
          logoUrl={logoUrl}
          logoSubtext={logoSubtext}
        />
        <button
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? "Close admin navigation" : "Open admin navigation"}
          className="inline-flex size-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700"
          onClick={() => setMobileOpen(!mobileOpen)}
          type="button"
        >
          {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            aria-label="Close admin navigation"
            className="absolute inset-0 bg-slate-950/40"
            onClick={() => setMobileOpen(false)}
            type="button"
          />
          <aside className="relative h-full w-[min(20rem,85vw)] border-r border-slate-200 shadow-xl">
            <div className="absolute right-2 top-2 z-10">
              <button
                aria-label="Close admin navigation"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                onClick={() => setMobileOpen(false)}
                type="button"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </div>
            {panel}
          </aside>
        </div>
      ) : null}
    </>
  );
}
