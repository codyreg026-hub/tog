import { Prisma } from "@prisma/client";
import { hasMinRole, type UserRole } from "@/lib/roles";

export type OrderCancellationKind = "UNPAID" | "PAID";

export const ORDER_CANCELLATION_REASON_CODES = [
  "CUSTOMER_REQUEST",
  "PAYMENT_FAILURE",
  "STOCK_UNAVAILABLE",
  "DUPLICATE_ORDER",
  "OTHER",
] as const;

export const REFUND_REASON_CODES = [
  "CUSTOMER_REQUEST",
  "DUPLICATE_PAYMENT",
  "ORDER_CANCELLED",
  "GOODS_RETURNED",
  "SERVICE_ISSUE",
  "PAYMENT_ERROR",
  "OTHER",
] as const;

export function canConfirmCashPayments(actorRole: UserRole): boolean {
  return hasMinRole(actorRole, "OPERATIONS_MANAGER");
}

export function canInitiateRefundRequest(
  actorRole: UserRole,
  capabilities: { orders: boolean; refunds: boolean },
): boolean {
  return (
    actorRole === "OPERATIONS_MANAGER" &&
    capabilities.orders &&
    capabilities.refunds
  );
}

export function getRefundDecisionStatus(
  actorRole: UserRole,
  actorId: string,
  requestedById: string,
  currentStatus: string,
  decision: "APPROVE" | "REJECT",
): "APPROVED" | "REJECTED" | null {
  if (
    actorRole !== "SUPER_ADMIN" ||
    actorId === requestedById ||
    currentStatus !== "PENDING_APPROVAL"
  ) {
    return null;
  }
  return decision === "APPROVE" ? "APPROVED" : "REJECTED";
}

export type PendingRefundRequestInput = {
  orderId: string;
  amount: Prisma.Decimal;
  method: "MPESA" | "CASH";
  reference: string;
  reasonCode: (typeof REFUND_REASON_CODES)[number];
  reason: string;
  requestedById: string;
  requestedAt: Date;
};

export function createPendingRefundRequestData(
  input: PendingRefundRequestInput,
) {
  return {
    ...input,
    status: "PENDING_APPROVAL" as const,
  };
}

export function getOrderCancellationKind(
  actorRole: UserRole,
  status: string,
): OrderCancellationKind | null {
  if (
    hasMinRole(actorRole, "SALES_AGENT") &&
    (status === "PENDING_CASH" || status === "PENDING_PAYMENT")
  ) {
    return "UNPAID";
  }
  if (
    hasMinRole(actorRole, "OPERATIONS_MANAGER") &&
    ["PAID", "DISPATCHED", "PROCESSING"].includes(status)
  ) {
    return "PAID";
  }
  return null;
}

export function isRefundEligibleOrder(
  status: string,
  cancelledAfterPayment: boolean,
): boolean {
  return (
    ["PAID", "DISPATCHED", "DELIVERED", "PROCESSING", "COMPLETED"].includes(
      status,
    ) ||
    (status === "CANCELLED" && cancelledAfterPayment)
  );
}

export function getRefundBalance(
  total: Prisma.Decimal,
  refunds: readonly { amount: Prisma.Decimal; status: string }[],
): Prisma.Decimal {
  const reserved = refunds.reduce(
    (sum, refund) =>
      refund.status === "APPROVED" || refund.status === "PENDING_APPROVAL"
        ? sum.plus(refund.amount)
        : sum,
    new Prisma.Decimal(0),
  );
  return total.minus(reserved);
}

export function isRefundAmountAllowed(
  total: Prisma.Decimal,
  reservedRefunds: Prisma.Decimal,
  amount: Prisma.Decimal,
): boolean {
  return amount.gt(0) && amount.lte(total.minus(reservedRefunds));
}

export function canConvertAcceptedQuote(
  status: string,
  convertedOrderId: string | null,
): boolean {
  return status === "ACCEPTED" && convertedOrderId === null;
}
