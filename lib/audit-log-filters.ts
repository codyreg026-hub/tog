import { Prisma } from "@prisma/client";
import type { UserRole } from "@/lib/roles";

export const FINANCIAL_AUDIT_ACTIONS = [
  "ORDER_CANCELLED",
  "ORDER_CREATED_FROM_QUOTE",
  "ORDER_ETIMS_CREDIT_NOTE_RECORDED",
  "ORDER_ETIMS_INVOICE_RECORDED",
  "ORDER_REFUND_APPROVED",
  "ORDER_REFUND_REJECTED",
  "ORDER_REFUND_REQUESTED",
  "QUOTE_ACCEPTED",
  "QUOTE_CONVERSION_PAYMENT_FAILED",
  "QUOTE_CONVERTED",
  "QUOTE_CREATED",
  "QUOTE_EXPIRED",
  "QUOTE_SENT",
  "QUOTE_UPDATED",
  "order.cash_payment_confirmed",
  "order.fulfillment_update",
] as const;

export type AuditLogFilters = {
  action: string;
  targetEntity: string;
  actorId: string;
  from: string;
  to: string;
};

export type AuditLogFilterResult =
  | { success: true; data: AuditLogFilters }
  | { success: false; error: string };

type AuditLogFilterInput = Partial<
  Record<keyof AuditLogFilters, string | string[]>
>;

function firstValue(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function parseAuditLogFilters(
  input: AuditLogFilterInput,
): AuditLogFilterResult {
  const filters: AuditLogFilters = {
    action: firstValue(input.action).trim().slice(0, 191),
    targetEntity: firstValue(input.targetEntity).trim().slice(0, 191),
    actorId: firstValue(input.actorId).trim().slice(0, 191),
    from: firstValue(input.from).trim(),
    to: firstValue(input.to).trim(),
  };
  if (
    (filters.from && !isCalendarDate(filters.from)) ||
    (filters.to && !isCalendarDate(filters.to))
  ) {
    return { success: false, error: "Use valid YYYY-MM-DD dates." };
  }
  if (filters.from && filters.to && filters.from > filters.to) {
    return {
      success: false,
      error: "The start date must be on or before the end date.",
    };
  }
  return { success: true, data: filters };
}

export function buildAuditLogWhere(
  role: UserRole,
  filters: AuditLogFilters,
): Prisma.AdminAuditLogWhereInput {
  const where: Prisma.AdminAuditLogWhereInput = {};
  const actionConditions: Prisma.StringFilter<"AdminAuditLog"> = {};
  if (role === "OPERATIONS_MANAGER") {
    actionConditions.in = [...FINANCIAL_AUDIT_ACTIONS];
  }
  if (filters.action) {
    actionConditions.contains = filters.action;
  }
  if (Object.keys(actionConditions).length > 0) {
    where.action = actionConditions;
  }
  if (filters.targetEntity) {
    where.targetEntity = { contains: filters.targetEntity };
  }
  if (filters.actorId) {
    where.actorId = filters.actorId;
  }
  if (filters.from || filters.to) {
    where.createdAt = {
      ...(filters.from
        ? { gte: new Date(`${filters.from}T00:00:00.000Z`) }
        : {}),
      ...(filters.to
        ? { lte: new Date(`${filters.to}T23:59:59.999Z`) }
        : {}),
    };
  }
  return where;
}
