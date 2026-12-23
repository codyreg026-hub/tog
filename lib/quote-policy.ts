import { Prisma } from "@prisma/client";
import { hasMinRole, type UserRole } from "@/lib/roles";

export function canManageQuotes(role: UserRole): boolean {
  return hasMinRole(role, "SALES_AGENT");
}

export function canOverrideQuotePricing(role: UserRole): boolean {
  return hasMinRole(role, "OPERATIONS_MANAGER");
}

export function isValidMpesaQuoteAmount(total: Prisma.Decimal): boolean {
  return (
    total.gt(0) &&
    total.isInteger() &&
    total.lte(new Prisma.Decimal("99999999"))
  );
}
