import Link from "next/link";
import {
  Activity,
  ArrowRight,
  ClipboardList,
  MapPinned,
  PackageSearch,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import { getAuthorityTierLabel } from "@/lib/roles";
import {
  getAdminCapabilitiesForUser,
  requirePageRoleLevel,
} from "@/lib/rbac";
import { hasMinRole } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const actor = await requirePageRoleLevel("TECHNICIAN");
  const capabilities = await getAdminCapabilitiesForUser(actor.id, actor.role);
  const surveyScope = capabilities.surveys
    ? {}
    : { assignedTechnicianId: actor.id };
  const activeSurveyStatuses = ["REQUESTED", "SCHEDULED", "ASSIGNED", "IN_PROGRESS"] as const;
  const [openSurveys, activeDispatches, pendingCash, pendingMpesa, lowStock] =
    await Promise.all([
      capabilities.surveys || capabilities.dispatch
        ? prisma.siteSurveyBooking.count({
            where: { ...surveyScope, status: { in: [...activeSurveyStatuses] } },
          })
        : Promise.resolve(0),
      capabilities.dispatch
        ? prisma.siteSurveyBooking.count({
            where: {
              ...surveyScope,
              status: { in: ["SCHEDULED", "ASSIGNED", "IN_PROGRESS"] },
            },
          })
        : Promise.resolve(0),
      capabilities.orders
        ? prisma.order.count({ where: { deletedAt: null, status: "PENDING_CASH" } })
        : Promise.resolve(0),
      capabilities.orders
        ? prisma.order.count({ where: { deletedAt: null, status: "PENDING_PAYMENT" } })
        : Promise.resolve(0),
      capabilities.catalog
        ? prisma.product.count({
            where: { deletedAt: null, stockCount: { lte: 3 } },
          })
        : Promise.resolve(0),
    ]);

  const metrics = [
    {
      label: "Open site surveys",
      value: openSurveys,
      icon: MapPinned,
      show: capabilities.surveys || capabilities.dispatch,
    },
    {
      label: "Active dispatches",
      value: activeDispatches,
      icon: Activity,
      show: capabilities.dispatch,
    },
    {
      label: "Pending cash orders",
      value: pendingCash,
      icon: ClipboardList,
      show: capabilities.orders,
    },
    {
      label: "Pending M-Pesa orders",
      value: pendingMpesa,
      icon: ClipboardList,
      show: capabilities.orders,
    },
    {
      label: "Low-stock products",
      value: lowStock,
      icon: PackageSearch,
      show: capabilities.catalog,
    },
  ].filter((metric) => metric.show);

  const quickLinks = [
    ...(hasMinRole(actor.role, "OPERATIONS_MANAGER")
      ? [{ href: "/admin/readiness", label: "Operational drills & go-live readiness" }]
      : []),
    ...(capabilities.dispatch
      ? [{ href: "/admin/field", label: "Field dispatch" }]
      : []),
    ...(capabilities.orders
      ? [
          { href: "/admin/orders", label: "Review orders" },
        ]
      : []),
    ...(capabilities.surveys
      ? [{ href: "/admin/surveys", label: "Survey desk" }]
      : []),
    ...(capabilities.catalog
      ? [{ href: "/admin/catalog", label: "Catalog & stock" }]
      : []),
  ];

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-7">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-emerald-700">
          Operations workspace · {getAuthorityTierLabel(actor.role)}
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
          Good day, {actor.name}
        </h1>
        <p className="mt-2 text-slate-600">
          Current workload and role-authorized operational summaries.
        </p>
      </div>

      <section aria-label="Operational KPIs" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <Card className="border-slate-200 bg-white" key={metric.label}>
              <CardHeader className="flex-row items-start justify-between">
                <CardTitle className="text-sm font-medium text-slate-600">{metric.label}</CardTitle>
                <span className="rounded-xl bg-emerald-50 p-2 text-emerald-700">
                  <Icon aria-hidden="true" className="size-4" />
                </span>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold tracking-tight text-slate-950">{metric.value}</p>
              </CardContent>
            </Card>
          );
        })}
      </section>

      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-bold text-slate-950">Quick navigation</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {quickLinks.map((item) => (
            <Link
              className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800"
              href={item.href}
              key={item.href}
            >
              {item.label}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
