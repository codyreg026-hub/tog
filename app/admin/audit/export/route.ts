import { NextResponse } from "next/server";
import { createAuditCsv } from "@/lib/audit-export";
import {
  buildAuditLogWhere,
  parseAuditLogFilters,
} from "@/lib/audit-log-filters";
import { prisma } from "@/lib/prisma";
import { requireAdminCapability, RoleAuthorizationError } from "@/lib/rbac";
import { hasMinRole } from "@/lib/roles";

export const runtime = "nodejs";

export async function GET(request: Request) {
  let actor;
  try {
    actor = await requireAdminCapability("orders");
    await requireAdminCapability("refunds");
    if (!hasMinRole(actor.role, "OPERATIONS_MANAGER")) {
      return new NextResponse("Forbidden", { status: 403 });
    }
  } catch (error: unknown) {
    if (error instanceof RoleAuthorizationError) {
      return new NextResponse(error.message, { status: error.status });
    }
    throw error;
  }

  const search = new URL(request.url).searchParams;
  const parsedFilters = parseAuditLogFilters({
    action: search.getAll("action"),
    targetEntity: search.getAll("targetEntity"),
    actorId: search.getAll("actorId"),
    from: search.getAll("from"),
    to: search.getAll("to"),
  });
  if (!parsedFilters.success) {
    return new NextResponse(parsedFilters.error, { status: 400 });
  }

  const logs = await prisma.adminAuditLog.findMany({
    where: buildAuditLogWhere(actor.role, parsedFilters.data),
    include: { actor: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 1000,
  });
  const csv = createAuditCsv(
    logs.map((log) => ({
      createdAt: log.createdAt,
      actorId: log.actorId,
      actorRole: log.actorRole,
      actorName: log.actor.name,
      action: log.action,
      targetEntity: log.targetEntity,
      targetId: log.targetId,
      metadata: log.metadata,
    })),
  );
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(csv, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="tog-audit-${date}.csv"`,
      "Content-Type": "text/csv; charset=utf-8",
    },
  });
}
