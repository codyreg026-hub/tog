import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateTaxBreakdown,
  decimalKesToCents,
  formatVatRateBps,
  summarizeTaxSnapshots,
} from "../lib/tax";
import {
  canRecordEtimsNumbers,
  createEtimsAuditMetadata,
} from "../lib/etims";

test("exclusive VAT calculates mixed standard, exempt, and zero-rated lines", () => {
  const breakdown = calculateTaxBreakdown(
    [
      { amountCents: 10_000, taxCategory: "STANDARD_16" },
      { amountCents: 2_500, taxCategory: "EXEMPT" },
      { amountCents: 500, taxCategory: "ZERO_RATED" },
    ],
    true,
    "TAX_EXCLUSIVE",
  );

  assert.equal(breakdown.subtotalCents, 13_000);
  assert.equal(breakdown.taxAmountCents, 1_600);
  assert.equal(breakdown.totalCents, 14_600);
  assert.deepEqual(breakdown.lineTaxCents, [1_600, 0, 0]);
  assert.deepEqual(breakdown.categories.STANDARD_16, {
    baseCents: 10_000,
    taxCents: 1_600,
    grossCents: 11_600,
  });
  assert.deepEqual(breakdown.categories.EXEMPT, {
    baseCents: 2_500,
    taxCents: 0,
    grossCents: 2_500,
  });
});

test("inclusive VAT is extracted from standard-rated amounts without changing total", () => {
  const breakdown = calculateTaxBreakdown(
    [
      { amountCents: 11_600, taxCategory: "STANDARD_16" },
      { amountCents: 2_500, taxCategory: "EXEMPT" },
      { amountCents: 500, taxCategory: "ZERO_RATED" },
    ],
    true,
    "TAX_INCLUSIVE",
  );

  assert.equal(breakdown.subtotalCents, 14_600);
  assert.equal(breakdown.taxAmountCents, 1_600);
  assert.equal(breakdown.totalCents, 14_600);
  assert.deepEqual(breakdown.lineTaxCents, [1_600, 0, 0]);
  assert.equal(breakdown.categories.STANDARD_16.baseCents, 10_000);
});

test("disabled VAT preserves totals and records zero tax", () => {
  const breakdown = calculateTaxBreakdown(
    [{ amountCents: 1_250, taxCategory: "STANDARD_16" }],
    false,
    "UNCONFIGURED",
  );

  assert.equal(breakdown.taxAmountCents, 0);
  assert.equal(breakdown.totalCents, 1_250);
});

test("enabling VAT without a configured pricing mode is rejected", () => {
  assert.throws(
    () =>
      calculateTaxBreakdown(
        [{ amountCents: 1_000, taxCategory: "STANDARD_16" }],
        true,
        "UNCONFIGURED",
      ),
    /pricing mode must be configured/,
  );
});

test("saved tax snapshots reproduce mixed-category document totals", () => {
  const summary = summarizeTaxSnapshots(
    [
      {
        amountCents: decimalKesToCents("100.00"),
        taxCategory: "STANDARD_16",
        taxAmountCents: decimalKesToCents("16.00"),
      },
      {
        amountCents: decimalKesToCents("20.00"),
        taxCategory: "ZERO_RATED",
        taxAmountCents: 0,
      },
    ],
    true,
    "TAX_EXCLUSIVE",
  );

  assert.equal(summary.subtotalCents, 12_000);
  assert.equal(summary.taxAmountCents, 1_600);
  assert.equal(summary.totalCents, 13_600);
});

test("configured VAT rate applies per category in exclusive and inclusive pricing", () => {
  const exclusive = calculateTaxBreakdown(
    [
      { amountCents: 10_000, taxCategory: "STANDARD_16" },
      { amountCents: 2_500, taxCategory: "EXEMPT" },
      { amountCents: 500, taxCategory: "ZERO_RATED" },
    ],
    true,
    "TAX_EXCLUSIVE",
    1650,
  );
  assert.equal(exclusive.taxAmountCents, 1_650);
  assert.equal(exclusive.totalCents, 14_650);
  assert.deepEqual(exclusive.lineTaxCents, [1_650, 0, 0]);

  const inclusive = calculateTaxBreakdown(
    [
      { amountCents: 11_650, taxCategory: "STANDARD_16" },
      { amountCents: 2_500, taxCategory: "EXEMPT" },
      { amountCents: 500, taxCategory: "ZERO_RATED" },
    ],
    true,
    "TAX_INCLUSIVE",
    1650,
  );
  assert.equal(inclusive.taxAmountCents, 1_650);
  assert.equal(inclusive.totalCents, 14_650);
  assert.deepEqual(inclusive.lineTaxCents, [1_650, 0, 0]);
  assert.equal(formatVatRateBps(1650), "16.5%");
});

test("eTIMS audit metadata records the changed order field and before/after values", () => {
  assert.deepEqual(
    createEtimsAuditMetadata(
      "etimsInvoiceNumber",
      "ORD-TEST-1",
      "INV-OLD",
      "INV-NEW",
    ),
    {
      orderNumber: "ORD-TEST-1",
      field: "etimsInvoiceNumber",
      before: "INV-OLD",
      after: "INV-NEW",
    },
  );
});

test("eTIMS references are restricted to Operations Manager and Super Admin", () => {
  assert.equal(canRecordEtimsNumbers("SALES_AGENT"), false);
  assert.equal(canRecordEtimsNumbers("OPERATIONS_MANAGER"), true);
  assert.equal(canRecordEtimsNumbers("SUPER_ADMIN"), true);
});
