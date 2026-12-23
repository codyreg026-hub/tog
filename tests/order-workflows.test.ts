import assert from "node:assert/strict";
import test from "node:test";
import { Prisma } from "@prisma/client";
import {
  canConfirmCashPayments,
  canConvertAcceptedQuote,
  canInitiateRefundRequest,
  createPendingRefundRequestData,
  getRefundBalance,
  getRefundDecisionStatus,
  getOrderCancellationKind,
  isRefundAmountAllowed,
  isRefundEligibleOrder,
} from "../lib/order-workflows";
import { restoreOrderStock } from "../lib/order-stock";
import { canManageQuotes } from "../lib/quote-policy";

test("paid cancellation restores direct and kit-component stock", async () => {
  const stock = new Map([
    ["panel-1", 2],
    ["battery-1", 1],
  ]);
  const tx = {
    product: {
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { stockCount: { increment: number } };
      }) => {
        const current = stock.get(where.id);
        if (current === undefined) {
          return { count: 0 };
        }
        stock.set(where.id, current + data.stockCount.increment);
        return { count: 1 };
      },
    },
  };
  await restoreOrderStock(tx, [
    {
      itemType: "PRODUCT",
      productId: "panel-1",
      kitId: null,
      includedProductItemsJson: null,
      quantity: 2,
    },
    {
      itemType: "KIT",
      productId: null,
      kitId: "kit-1",
      includedProductItemsJson: JSON.stringify([
        { productId: "panel-1", quantity: 3 },
        { productId: "battery-1", quantity: 2 },
      ]),
      quantity: 2,
    },
    {
      itemType: "SERVICE",
      productId: null,
      kitId: null,
      includedProductItemsJson: null,
      quantity: 1,
    },
  ]);

  assert.equal(stock.get("panel-1"), 10);
  assert.equal(stock.get("battery-1"), 5);
});

test("cancellation permissions and statuses prevent a second stock restoration", () => {
  assert.equal(
    getOrderCancellationKind("SALES_AGENT", "PENDING_CASH"),
    "UNPAID",
  );
  assert.equal(
    getOrderCancellationKind("SALES_AGENT", "PENDING_PAYMENT"),
    "UNPAID",
  );
  assert.equal(getOrderCancellationKind("SALES_AGENT", "PAID"), null);
  assert.equal(
    getOrderCancellationKind("OPERATIONS_MANAGER", "DISPATCHED"),
    "PAID",
  );
  assert.equal(
    getOrderCancellationKind("OPERATIONS_MANAGER", "DELIVERED"),
    null,
  );
  assert.equal(
    getOrderCancellationKind("OPERATIONS_MANAGER", "CANCELLED"),
    null,
  );
});

test("refund validation enforces paid-order eligibility and remaining balance", () => {
  assert.equal(isRefundEligibleOrder("PAID", false), true);
  assert.equal(isRefundEligibleOrder("DISPATCHED", false), true);
  assert.equal(isRefundEligibleOrder("DELIVERED", false), true);
  assert.equal(isRefundEligibleOrder("CANCELLED", true), true);
  assert.equal(isRefundEligibleOrder("CANCELLED", false), false);
  assert.equal(isRefundEligibleOrder("PENDING_PAYMENT", false), false);

  assert.equal(
    isRefundAmountAllowed(
      new Prisma.Decimal("1000.00"),
      new Prisma.Decimal("300.00"),
      new Prisma.Decimal("700.00"),
    ),
    true,
  );
  assert.equal(
    isRefundAmountAllowed(
      new Prisma.Decimal("1000.00"),
      new Prisma.Decimal("300.00"),
      new Prisma.Decimal("700.01"),
    ),
    false,
  );
  assert.equal(
    isRefundAmountAllowed(
      new Prisma.Decimal("1000.00"),
      new Prisma.Decimal("300.00"),
      new Prisma.Decimal("0"),
    ),
    false,
  );
});

test("refund requests are L3-only and require order and refund capabilities", () => {
  assert.equal(
    canInitiateRefundRequest("SALES_AGENT", { orders: true, refunds: true }),
    false,
  );
  assert.equal(
    canInitiateRefundRequest("OPERATIONS_MANAGER", {
      orders: true,
      refunds: true,
    }),
    true,
  );
  assert.equal(
    canInitiateRefundRequest("OPERATIONS_MANAGER", {
      orders: true,
      refunds: false,
    }),
    false,
  );
  assert.equal(
    canInitiateRefundRequest("SUPER_ADMIN", { orders: true, refunds: true }),
    false,
  );

  const request = createPendingRefundRequestData({
    orderId: "order-1",
    amount: new Prisma.Decimal("25.00"),
    method: "CASH",
    reference: "REQ-001",
    reasonCode: "DUPLICATE_PAYMENT",
    reason: "Duplicate payment.",
    requestedById: "finance-1",
    requestedAt: new Date("2026-12-15T07:00:00.000Z"),
  });
  assert.equal(request.status, "PENDING_APPROVAL");
  assert.equal(request.requestedById, "finance-1");
});

test("only a distinct Super Admin can approve or reject pending refund requests", () => {
  assert.equal(
    getRefundDecisionStatus(
      "OPERATIONS_MANAGER",
      "finance-1",
      "finance-1",
      "PENDING_APPROVAL",
      "APPROVE",
    ),
    null,
  );
  assert.equal(
    getRefundDecisionStatus(
      "SALES_AGENT",
      "sales-1",
      "finance-1",
      "PENDING_APPROVAL",
      "APPROVE",
    ),
    null,
  );
  assert.equal(
    getRefundDecisionStatus(
      "SUPER_ADMIN",
      "admin-1",
      "finance-1",
      "PENDING_APPROVAL",
      "APPROVE",
    ),
    "APPROVED",
  );
  assert.equal(
    getRefundDecisionStatus(
      "SUPER_ADMIN",
      "admin-1",
      "finance-1",
      "PENDING_APPROVAL",
      "REJECT",
    ),
    "REJECTED",
  );
  assert.equal(
    getRefundDecisionStatus(
      "SUPER_ADMIN",
      "finance-1",
      "finance-1",
      "PENDING_APPROVAL",
      "APPROVE",
    ),
    null,
  );
  assert.equal(
    getRefundDecisionStatus(
      "SUPER_ADMIN",
      "admin-1",
      "finance-1",
      "APPROVED",
      "REJECT",
    ),
    null,
  );
});

test("refund balance reserves pending and approved amounts but releases rejected amounts", () => {
  const balance = getRefundBalance(new Prisma.Decimal("1000.00"), [
    { amount: new Prisma.Decimal("200.00"), status: "APPROVED" },
    { amount: new Prisma.Decimal("300.00"), status: "PENDING_APPROVAL" },
    { amount: new Prisma.Decimal("400.00"), status: "REJECTED" },
  ]);
  assert.equal(balance.toFixed(2), "500.00");
  assert.equal(
    isRefundAmountAllowed(
      new Prisma.Decimal("1000.00"),
      new Prisma.Decimal("500.00"),
      new Prisma.Decimal("500.00"),
    ),
    true,
  );
  assert.equal(
    isRefundAmountAllowed(
      new Prisma.Decimal("1000.00"),
      new Prisma.Decimal("500.00"),
      new Prisma.Decimal("500.01"),
    ),
    false,
  );
});

test("accepted quotes can be converted only once", () => {
  assert.equal(canConvertAcceptedQuote("ACCEPTED", null), true);
  assert.equal(canConvertAcceptedQuote("DRAFT", null), false);
  assert.equal(canConvertAcceptedQuote("SENT", null), false);
  assert.equal(canConvertAcceptedQuote("CONVERTED", "order-1"), false);
  assert.equal(canConvertAcceptedQuote("ACCEPTED", "order-1"), false);
});

test("custom quote access starts at Sales Agent rank", () => {
  assert.equal(canManageQuotes("CUSTOMER"), false);
  assert.equal(canManageQuotes("TECHNICIAN"), false);
  assert.equal(canManageQuotes("SALES_AGENT"), true);
  assert.equal(canManageQuotes("OPERATIONS_MANAGER"), true);
  assert.equal(canManageQuotes("SUPER_ADMIN"), true);
});

test("cash confirmation remains restricted to Operations+", () => {
  for (const role of ["CUSTOMER", "TECHNICIAN", "SALES_AGENT"] as const) {
    assert.equal(canConfirmCashPayments(role), false);
  }
  assert.equal(canConfirmCashPayments("OPERATIONS_MANAGER"), true);
  assert.equal(canConfirmCashPayments("SUPER_ADMIN"), true);
});
