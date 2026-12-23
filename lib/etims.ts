import type { UserRole } from "@prisma/client";

export type EtimsNumberField = "etimsInvoiceNumber" | "etimsCreditNoteNumber";

export const ETIMS_CREDIT_NOTE_REASON_CODES = [
  "GOODS_RETURNED",
  "ORDER_CANCELLED",
  "PRICING_CORRECTION",
  "DUPLICATE_INVOICE",
  "OTHER",
] as const;

export function canRecordEtimsNumbers(role: UserRole): boolean {
  return role === "OPERATIONS_MANAGER" || role === "SUPER_ADMIN";
}

export function createEtimsAuditMetadata(
  field: EtimsNumberField,
  orderNumber: string,
  previousValue: string | null,
  nextValue: string,
) {
  return {
    orderNumber,
    field,
    before: previousValue,
    after: nextValue,
  };
}
