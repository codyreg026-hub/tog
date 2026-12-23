import assert from "node:assert/strict";
import test from "node:test";
import {
  getOrderDocumentPresentation,
  UNPAID_PROFORMA_NOTICE,
} from "../lib/order-receipt-policy";

const orderNumber = "ORD-ORDER-123";
const persistedReceiptNumber = "RCP-2026-ORD-ORDER-123";

test("pending orders can only produce an unpaid proforma without an official receipt number", () => {
  for (const status of ["PENDING", "PENDING_PAYMENT", "PENDING_CASH"]) {
    assert.deepEqual(
      getOrderDocumentPresentation(status, persistedReceiptNumber, orderNumber),
      {
        kind: "PROFORMA",
        documentTitle: "Unpaid Proforma Invoice",
        linkLabel: "View proforma invoice",
        receiptNumber: null,
        badgeLabel: "UNPAID / PROFORMA",
        notice: UNPAID_PROFORMA_NOTICE,
      },
    );
  }
});

test("failed and cancelled orders cannot produce a receipt or proforma", () => {
  for (const status of ["FAILED", "CANCELLED"]) {
    assert.equal(
      getOrderDocumentPresentation(status, persistedReceiptNumber, orderNumber),
      null,
    );
  }
});

test("paid, fulfilled, and refunded orders require and display a persisted receipt", () => {
  for (const status of [
    "PAID",
    "DISPATCHED",
    "DELIVERED",
    "PARTIALLY_REFUNDED",
    "REFUNDED",
  ]) {
    assert.deepEqual(
      getOrderDocumentPresentation(status, persistedReceiptNumber, orderNumber),
      {
        kind: "PAYMENT_RECEIPT",
        documentTitle: "Payment Receipt",
        linkLabel: "View payment receipt",
        receiptNumber: persistedReceiptNumber,
        badgeLabel: null,
        notice: null,
      },
    );
  }
});

test("paid orders without a valid persisted receipt number cannot render a receipt", () => {
  assert.equal(
    getOrderDocumentPresentation("PAID", null, orderNumber),
    null,
  );
  assert.equal(
    getOrderDocumentPresentation(
      "PAID",
      "RCP-2026-ORD-OTHER",
      orderNumber,
    ),
    null,
  );
});
