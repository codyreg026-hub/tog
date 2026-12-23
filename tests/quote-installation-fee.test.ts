import assert from "node:assert/strict";
import test from "node:test";
import { Prisma } from "@prisma/client";
import {
  calculateSuggestedInstallationFeeCents,
  getRequiredQuoteProductQuantities,
  hasSufficientQuoteStock,
} from "../lib/quote-items";
import {
  canOverrideQuotePricing,
  isValidMpesaQuoteAmount,
} from "../lib/quote-policy";

test("suggested installation fee is 10 percent of product subtotal, rounded to cents", () => {
  assert.equal(calculateSuggestedInstallationFeeCents(0), 0);
  assert.equal(calculateSuggestedInstallationFeeCents(125_000), 12_500);
  assert.equal(calculateSuggestedInstallationFeeCents(100_005), 10_001);
});

test("suggested installation fee rejects invalid product subtotals", () => {
  assert.throws(() => calculateSuggestedInstallationFeeCents(-1), RangeError);
  assert.throws(
    () => calculateSuggestedInstallationFeeCents(Number.MAX_SAFE_INTEGER + 1),
    RangeError,
  );
});

test("manual quote pricing is restricted to Operations Manager and above", () => {
  assert.equal(canOverrideQuotePricing("TECHNICIAN"), false);
  assert.equal(canOverrideQuotePricing("SALES_AGENT"), false);
  assert.equal(canOverrideQuotePricing("OPERATIONS_MANAGER"), true);
  assert.equal(canOverrideQuotePricing("SUPER_ADMIN"), true);
});

test("M-Pesa quote totals must be positive whole KES within the Daraja limit", () => {
  assert.equal(isValidMpesaQuoteAmount(new Prisma.Decimal("12500")), true);
  assert.equal(isValidMpesaQuoteAmount(new Prisma.Decimal("12500.50")), false);
  assert.equal(isValidMpesaQuoteAmount(new Prisma.Decimal("0")), false);
  assert.equal(isValidMpesaQuoteAmount(new Prisma.Decimal("100000000")), false);
});

test("quote stock requirements combine duplicate product lines and ignore services", () => {
  const requirements = getRequiredQuoteProductQuantities([
    {
      type: "PRODUCT",
      productId: "panel-1",
      sku: "PANEL",
      description: "Solar panel",
      quantity: 3,
      unitPrice: "100.00",
    },
    {
      type: "SERVICE",
      description: "Installation",
      quantity: 1,
      unitPrice: "500.00",
    },
    {
      type: "PRODUCT",
      productId: "panel-1",
      sku: "PANEL",
      description: "Solar panel",
      quantity: 2,
      unitPrice: "100.00",
    },
  ]);

  assert.deepEqual([...requirements], [["panel-1", 5]]);
  assert.equal(
    hasSufficientQuoteStock(
      requirements,
      new Map([["panel-1", 5]]),
    ),
    true,
  );
  assert.equal(
    hasSufficientQuoteStock(
      requirements,
      new Map([["panel-1", 4]]),
    ),
    false,
  );
});
