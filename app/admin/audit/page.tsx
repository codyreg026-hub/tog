import { Search } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { SmartPromptBanner } from "@/components/ui/SmartPromptBanner";
import { prisma } from "@/lib/prisma";
import { requirePageCapability, requirePageRoleLevel } from "@/lib/rbac";
import {
  buildAuditLogWhere,
  parseAuditLogFilters,
} from "@/lib/audit-log-filters";

export const dynamic = "force-dynamic";

type SearchParams = {
  action?: string | string[];
  targetEntity?: string | string[];
  actorId?: string | string[];
  from?: string | string[];
  to?: string | string[];
};

function formatDate(value: Date): string {
  return new Intl.DateTimeFormat("en-KE", {
    dateStyle: "medium",
    timeStyle: "medium",
  }).format(value);
}

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePageRoleLevel("OPERATIONS_MANAGER");
  if (actor.role === "OPERATIONS_MANAGER") {
    await requirePageCapability("orders");
    await requirePageCapability("refunds");
  }
  const params = await searchParams;
  const parsedFilters = parseAuditLogFilters(params);
  const filters = parsedFilters.success
    ? parsedFilters.data
    : { action: "", targetEntity: "", actorId: "", from: "", to: "" };
  const logs = parsedFilters.success
    ? await prisma.adminAuditLog.findMany({
        where: buildAuditLogWhere(actor.role, filters),
        include: {
          actor: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      })
    : [];
  const exportParams = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) {
      exportParams.set(key, value);
    }
  }
  const exportHref = `/admin/audit/export${exportParams.size ? `?${exportParams.toString()}` : ""}`;
  const isFinancialReview = actor.role === "OPERATIONS_MANAGER";

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-violet-700">
            {isFinancialReview ? "Level 3 · Financial audit review" : "Level 4 · Immutable record"}
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Audit Logs</h1>
          <p className="mt-2 text-slate-600">
            {isFinancialReview
              ? "Read-only financial and order audit entries. Account and system administration events are restricted to Super Admins."
              : "Read-only record of privileged changes and staff activity."}{" "}
            Showing the newest 200 matching entries.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href={exportHref}>Export CSV (up to 1,000)</Link>
        </Button>
      </div>

      <form action="/admin/audit" className="mb-5 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3" method="get">
        <label className="grid gap-1 text-xs font-semibold text-slate-600">
          Action
          <Input defaultValue={filters.action} maxLength={191} name="action" placeholder="ORDER_REFUND_APPROVED" />
        </label>
        <label className="grid gap-1 text-xs font-semibold text-slate-600">
          Target entity
          <Input defaultValue={filters.targetEntity} maxLength={191} name="targetEntity" placeholder="Order, Refund, Quote..." />
        </label>
        <label className="grid gap-1 text-xs font-semibold text-slate-600">
          Actor user ID
          <Input defaultValue={filters.actorId} maxLength={191} name="actorId" />
        </label>
        <label className="grid gap-1 text-xs font-semibold text-slate-600">
          From
          <Input defaultValue={filters.from} name="from" type="date" />
        </label>
        <label className="grid gap-1 text-xs font-semibold text-slate-600">
          Through
          <Input defaultValue={filters.to} name="to" type="date" />
        </label>
        <div className="flex items-end gap-2">
          <Button type="submit">
            <Search aria-hidden="true" /> Filter logs
          </Button>
          <Button asChild variant="ghost">
            <Link href="/admin/audit">Clear</Link>
          </Button>
        </div>
      </form>

      {!parsedFilters.success ? (
        <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {parsedFilters.error}
        </p>
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50 hover:bg-slate-50">
              <TableHead>Timestamp</TableHead>
              <TableHead>Actor</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Target</TableHead>
              <TableHead>Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.map((log) => (
              <TableRow className="align-top" key={log.id}>
                <TableCell className="min-w-40 text-xs text-slate-600">{formatDate(log.createdAt)}</TableCell>
                <TableCell className="min-w-48">
                  <p className="font-semibold text-slate-900">{log.actor.name}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{log.actor.email}</p>
                  <p className="mt-0.5 break-all font-mono text-[10px] text-slate-500">{log.actorId}</p>
                  <Badge className="mt-1 border-slate-200 bg-slate-50 text-slate-700" variant="outline">
                    {log.actorRole.replaceAll("_", " ")}
                  </Badge>
                </TableCell>
                <TableCell className="min-w-48">
                  <Badge className="border-violet-200 bg-violet-50 text-violet-900" variant="outline">
                    {log.action}
                  </Badge>
                </TableCell>
                <TableCell className="min-w-52">
                  <p className="font-medium text-slate-800">{log.targetEntity}</p>
                  <p className="mt-1 break-all font-mono text-xs text-slate-500">{log.targetId}</p>
                </TableCell>
                <TableCell className="min-w-80">
                  <pre className="max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-700">
                    {log.metadata === null
                      ? "No metadata"
                      : JSON.stringify(log.metadata, null, 2)}
                  </pre>
                </TableCell>
              </TableRow>
            ))}
            {logs.length === 0 ? (
              <TableRow>
                <TableCell className="py-12 text-center text-slate-500" colSpan={5}>
                  <SmartPromptBanner
                    description="Clear the filters to review the latest audit activity."
                    primaryAction={{ href: "/admin/audit", label: "Clear filters" }}
                    title="No audit entries match these filters"
                  />
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
