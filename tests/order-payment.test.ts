import assert from "node:assert/strict";
import test from "node:test";
import { Prisma } from "@prisma/client";
import {
  isExpectedMpesaAmount,
  processFailedMpesaPayment,
  processSuccessfulMpesaPayment,
  type MpesaPaymentTransaction,
} from "../lib/mpesa-payment";
import { OrderStockError } from "../lib/order-stock";
import { publicOrderStatus } from "../lib/order-tracking";

test("successful payment claims a pending order and decrements stock only once", async () => {
  const state = {
    status: "PENDING_PAYMENT" as "PENDING_PAYMENT" | "PAID" | "CANCELLED",
    checkoutRequestId: "ws_CO_TEST_123",
    receipt: null as string | null,
    officialReceipt: null as string | null,
    paymentEvents: [] as Array<Record<string, unknown>>,
    stock: 5,
    decrementCalls: 0,
  };
  const tx: MpesaPaymentTransaction = {
    order: {
      findUnique: async ({ where }) =>
        state.receipt === where.mpesaReceiptNumber ? { id: "order-1" } : null,
      updateMany: async ({ where, data }) => {
        if (
          state.status !== where.status ||
          where.id !== "order-1" ||
          state.checkoutRequestId !== where.mpesaCheckoutRequestId
        ) {
          return { count: 0 };
        }
        state.status = data.status;
        state.receipt = data.mpesaReceiptNumber ?? state.receipt;
        state.officialReceipt = data.receiptNumber ?? state.officialReceipt;
        return { count: 1 };
      },
    },
    orderPaymentEvent: {
      create: async ({ data }) => {
        state.paymentEvents.push(data);
      },
    },
    product: {
      updateMany: async ({ where, data }) => {
        if (state.stock < where.stockCount.gte) {
          return { count: 0 };
        }
        state.stock -= data.stockCount.decrement;
        state.decrementCalls += 1;
        return { count: 1 };
      },
    },
  };
  const pendingOrder = {
    id: "order-1",
    orderNumber: "ORD-ORDER-1",
    items: [
      {
        itemType: "PRODUCT" as const,
        productId: "panel-1",
        kitId: null,
        includedProductItemsJson: null,
        quantity: 2,
      },
    ],
  };

  const first = await processSuccessfulMpesaPayment(
    tx,
    pendingOrder,
    state.checkoutRequestId,
    "QAB1234567",
    new Prisma.Decimal("12500.00"),
  );
  const duplicate = await processSuccessfulMpesaPayment(
    tx,
    pendingOrder,
    state.checkoutRequestId,
    "QAB1234567",
    new Prisma.Decimal("12500.00"),
  );

  assert.equal(first, "PROCESSED");
  assert.equal(duplicate, "DUPLICATE_RECEIPT");
  assert.equal(state.status, "PAID");
  assert.equal(state.officialReceipt, "RCP-2026-ORD-ORDER-1");
  assert.equal(state.stock, 3);
  assert.equal(state.decrementCalls, 1);
  assert.equal(state.paymentEvents.length, 1);
  assert.deepEqual(state.paymentEvents[0], {
    orderId: "order-1",
    checkoutRequestId: state.checkoutRequestId,
    outcome: "MPESA_PAYMENT_CONFIRMED",
    resultCode: "0",
    amount: new Prisma.Decimal("12500.00"),
    mpesaReceiptNumber: "QAB1234567",
  });
  assert.equal(publicOrderStatus(state.status, "MPESA"), "PAID");
});

test("an already-claimed order with a different receipt cannot decrement stock again", async () => {
  const tx: MpesaPaymentTransaction = {
    order: {
      findUnique: async () => null,
      updateMany: async () => ({ count: 0 }),
    },
    orderPaymentEvent: {
      create: async () => {
        assert.fail("A replay must not create another payment event.");
      },
    },
    product: {
      updateMany: async () => {
        assert.fail("Stock must not be changed after the order is already paid.");
      },
    },
  };

  const result = await processSuccessfulMpesaPayment(
    tx,
    {
      id: "order-1",
      orderNumber: "ORD-ORDER-1",
      items: [{
        itemType: "PRODUCT",
        productId: "panel-1",
        kitId: null,
        includedProductItemsJson: null,
        quantity: 1,
      }],
    },
    "ws_CO_TEST_123",
    "QAB7654321",
    new Prisma.Decimal("12500.00"),
  );

  assert.equal(result, "ALREADY_PROCESSED");
});

test("M-Pesa amount must exactly match the persisted Decimal order total", () => {
  assert.equal(
    isExpectedMpesaAmount(new Prisma.Decimal("12500.00"), new Prisma.Decimal("12500")),
    true,
  );
  assert.equal(
    isExpectedMpesaAmount(new Prisma.Decimal("12499.99"), new Prisma.Decimal("12500")),
    false,
  );
});

test("stock decrement fails rather than allowing a negative balance", async () => {
  const tx: MpesaPaymentTransaction = {
    order: {
      findUnique: async () => null,
      updateMany: async () => ({ count: 1 }),
    },
    orderPaymentEvent: {
      create: async () => undefined,
    },
    product: {
      updateMany: async () => ({ count: 0 }),
    },
  };

  await assert.rejects(
    processSuccessfulMpesaPayment(
      tx,
      {
        id: "order-1",
        orderNumber: "ORD-ORDER-1",
        items: [{
          itemType: "PRODUCT",
          productId: "panel-1",
          kitId: null,
          includedProductItemsJson: null,
          quantity: 2,
        }],
      },
      "ws_CO_TEST_123",
      "QAB1234567",
      new Prisma.Decimal("12500.00"),
    ),
    OrderStockError,
  );
});

test("failed callback cancellation and its event are claimed once", async () => {
  const state = {
    status: "PENDING_PAYMENT" as "PENDING_PAYMENT" | "CANCELLED",
    receiptNumber: null as string | null,
    events: [] as Array<Record<string, unknown>>,
  };
  const tx: MpesaPaymentTransaction = {
    order: {
      findUnique: async () => null,
      updateMany: async ({ where, data }) => {
        if (state.status !== where.status || data.status !== "CANCELLED") {
          return { count: 0 };
        }
        state.status = "CANCELLED";
        state.receiptNumber = data.receiptNumber ?? null;
        return { count: 1 };
      },
    },
    orderPaymentEvent: {
      create: async ({ data }) => {
        state.events.push(data);
      },
    },
    product: {
      updateMany: async () => ({ count: 0 }),
    },
  };

  assert.equal(
    await processFailedMpesaPayment(tx, "order-1", "ws_CO_TEST_123", 1032),
    "PROCESSED",
  );
  assert.equal(
    await processFailedMpesaPayment(tx, "order-1", "ws_CO_TEST_123", 1032),
    "ALREADY_PROCESSED",
  );
  assert.equal(state.status, "CANCELLED");
  assert.equal(state.receiptNumber, null);
  assert.deepEqual(state.events, [{
    orderId: "order-1",
    checkoutRequestId: "ws_CO_TEST_123",
    outcome: "MPESA_PAYMENT_FAILED",
    resultCode: "1032",
  }]);
});

test("public order status maps payment, fulfillment, and cancellation states", () => {
  assert.equal(publicOrderStatus("PENDING_PAYMENT", "MPESA"), "PENDING_PAYMENT");
  assert.equal(publicOrderStatus("PENDING_CASH", "CASH"), "PENDING_CASH");
  assert.equal(publicOrderStatus("PAID", "MPESA"), "PAID");
  assert.equal(publicOrderStatus("DISPATCHED", "MPESA"), "DISPATCHED");
  assert.equal(publicOrderStatus("DELIVERED", "MPESA"), "DELIVERED");
  assert.equal(publicOrderStatus("CANCELLED", "CASH"), "CANCELLED");
});
