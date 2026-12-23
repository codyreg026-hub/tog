export const TAX_CATEGORIES = [
  "STANDARD_16",
  "EXEMPT",
  "ZERO_RATED",
] as const;

export type TaxCategory = (typeof TAX_CATEGORIES)[number];

export const VAT_PRICING_MODES = [
  "UNCONFIGURED",
  "TAX_EXCLUSIVE",
  "TAX_INCLUSIVE",
] as const;

export type VatPricingMode = (typeof VAT_PRICING_MODES)[number];

export type TaxLineInput = {
  amountCents: number;
  taxCategory: TaxCategory;
};

export type TaxSnapshotLine = TaxLineInput & {
  taxAmountCents: number;
};

export type TaxCategoryBreakdown = {
  baseCents: number;
  taxCents: number;
  grossCents: number;
};

export type TaxBreakdown = {
  subtotalCents: number;
  taxAmountCents: number;
  totalCents: number;
  lineTaxCents: number[];
  categories: Record<TaxCategory, TaxCategoryBreakdown>;
};

const VAT_BASIS_POINT_DENOMINATOR = 10_000;

function roundRatio(numerator: number, denominator: number): number {
  return Math.floor((numerator + denominator / 2) / denominator);
}

function validateAmountCents(amountCents: number): void {
  if (!Number.isSafeInteger(amountCents) || amountCents < 0) {
    throw new RangeError("Tax line amount must be non-negative integer cents.");
  }
}

function validateVatRateBps(rateBps: number): void {
  if (!Number.isSafeInteger(rateBps) || rateBps < 0 || rateBps > 10_000) {
    throw new RangeError("Standard VAT rate must be between 0 and 10000 basis points.");
  }
}

export function calculateTaxBreakdown(
  lines: readonly TaxLineInput[],
  vatEnabled: boolean,
  vatPricingMode: VatPricingMode,
  standardVatRateBps = 1600,
): TaxBreakdown {
  if (vatEnabled && vatPricingMode === "UNCONFIGURED") {
    throw new Error("VAT pricing mode must be configured before VAT is enabled.");
  }
  validateVatRateBps(standardVatRateBps);

  const categories: Record<TaxCategory, TaxCategoryBreakdown> = {
    STANDARD_16: { baseCents: 0, taxCents: 0, grossCents: 0 },
    EXEMPT: { baseCents: 0, taxCents: 0, grossCents: 0 },
    ZERO_RATED: { baseCents: 0, taxCents: 0, grossCents: 0 },
  };
  const lineTaxCents: number[] = [];
  let subtotalCents = 0;
  let taxAmountCents = 0;

  for (const line of lines) {
    validateAmountCents(line.amountCents);
    const taxApplies = vatEnabled && line.taxCategory === "STANDARD_16";
    const taxCents = !taxApplies
      ? 0
      : vatPricingMode === "TAX_INCLUSIVE"
        ? roundRatio(
            line.amountCents * standardVatRateBps,
            VAT_BASIS_POINT_DENOMINATOR + standardVatRateBps,
          )
        : roundRatio(
            line.amountCents * standardVatRateBps,
            VAT_BASIS_POINT_DENOMINATOR,
          );
    const baseCents =
      vatEnabled && vatPricingMode === "TAX_INCLUSIVE"
        ? line.amountCents - taxCents
        : line.amountCents;
    const grossCents =
      vatEnabled && vatPricingMode === "TAX_EXCLUSIVE"
        ? line.amountCents + taxCents
        : line.amountCents;
    const category = categories[line.taxCategory];

    subtotalCents += line.amountCents;
    taxAmountCents += taxCents;
    category.baseCents += baseCents;
    category.taxCents += taxCents;
    category.grossCents += grossCents;
    lineTaxCents.push(taxCents);
  }

  const totalCents =
    vatEnabled && vatPricingMode === "TAX_EXCLUSIVE"
      ? subtotalCents + taxAmountCents
      : subtotalCents;
  if (!Number.isSafeInteger(totalCents)) {
    throw new RangeError("Tax-inclusive total exceeds the supported range.");
  }

  return {
    subtotalCents,
    taxAmountCents,
    totalCents,
    lineTaxCents,
    categories,
  };
}

export function summarizeTaxSnapshots(
  lines: readonly TaxSnapshotLine[],
  vatEnabled: boolean,
  vatPricingMode: VatPricingMode,
  standardVatRateBps = 1600,
): TaxBreakdown {
  if (vatEnabled && vatPricingMode === "UNCONFIGURED") {
    throw new Error("VAT pricing mode must be configured before VAT is enabled.");
  }
  validateVatRateBps(standardVatRateBps);

  const categories: Record<TaxCategory, TaxCategoryBreakdown> = {
    STANDARD_16: { baseCents: 0, taxCents: 0, grossCents: 0 },
    EXEMPT: { baseCents: 0, taxCents: 0, grossCents: 0 },
    ZERO_RATED: { baseCents: 0, taxCents: 0, grossCents: 0 },
  };
  let subtotalCents = 0;
  let taxAmountCents = 0;

  for (const line of lines) {
    validateAmountCents(line.amountCents);
    validateAmountCents(line.taxAmountCents);
    const baseCents =
      vatEnabled && vatPricingMode === "TAX_INCLUSIVE"
        ? line.amountCents - line.taxAmountCents
        : line.amountCents;
    if (baseCents < 0) {
      throw new RangeError("Tax amount cannot exceed an inclusive line total.");
    }
    const grossCents =
      vatEnabled && vatPricingMode === "TAX_EXCLUSIVE"
        ? line.amountCents + line.taxAmountCents
        : line.amountCents;
    const category = categories[line.taxCategory];
    subtotalCents += line.amountCents;
    taxAmountCents += line.taxAmountCents;
    category.baseCents += baseCents;
    category.taxCents += line.taxAmountCents;
    category.grossCents += grossCents;
  }

  return {
    subtotalCents,
    taxAmountCents,
    totalCents:
      vatEnabled && vatPricingMode === "TAX_EXCLUSIVE"
        ? subtotalCents + taxAmountCents
        : subtotalCents,
    lineTaxCents: lines.map((line) => line.taxAmountCents),
    categories,
  };
}

export function decimalKesToCents(value: string): number {
  const normalized = value.trim();
  const match = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(normalized);
  if (!match) {
    throw new RangeError("KES amount must have up to two decimal places.");
  }
  const whole = Number(match[1]);
  const fraction = Number((match[2] ?? "").padEnd(2, "0"));
  const cents = whole * 100 + fraction;
  validateAmountCents(cents);
  return cents;
}

export function centsToDecimalKes(cents: number): string {
  validateAmountCents(cents);
  const whole = Math.floor(cents / 100);
  const fraction = String(cents % 100).padStart(2, "0");
  return `${whole}.${fraction}`;
}

export function formatVatRateBps(rateBps: number): string {
  validateVatRateBps(rateBps);
  const whole = Math.floor(rateBps / 100);
  const fraction = rateBps % 100;
  return fraction === 0
    ? `${whole}%`
    : `${whole}.${String(fraction).padStart(2, "0").replace(/0$/, "")}%`;
}

export function taxCategoryLabel(
  category: TaxCategory,
  standardVatRateBps = 1600,
): string {
  switch (category) {
    case "STANDARD_16":
      return `Standard-rated (${formatVatRateBps(standardVatRateBps)})`;
    case "EXEMPT":
      return "Exempt";
    case "ZERO_RATED":
      return "Zero-rated";
  }
}
