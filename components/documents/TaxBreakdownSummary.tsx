import {
  TAX_CATEGORIES,
  formatVatRateBps,
  taxCategoryLabel,
  type TaxBreakdown,
  type TaxCategory,
  type VatPricingMode,
} from "@/lib/tax";

const currency = new Intl.NumberFormat("en-KE", {
  style: "currency",
  currency: "KES",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function TaxBreakdownSummary({
  breakdown,
  vatEnabled,
  vatPricingMode,
  standardVatRateBps,
}: {
  breakdown: TaxBreakdown;
  vatEnabled: boolean;
  vatPricingMode: VatPricingMode;
  standardVatRateBps: number;
}) {
  const categories = TAX_CATEGORIES.filter(
    (category) => breakdown.categories[category].baseCents > 0,
  );
  const hasTaxableSupplies = categories.includes("STANDARD_16");
  const formatCents = (value: number) => currency.format(value / 100);

  return (
    <section className="print-avoid-break mt-3 rounded-lg border border-slate-200 p-3 text-xs">
      <h2 className="mb-2 text-sm font-bold">VAT / Tax breakdown</h2>
      {!vatEnabled ? (
        <p className="text-slate-600">
          VAT was not applied; VAT settings were disabled when this document was
          issued.
        </p>
      ) : (
        <>
          {categories.map((category: TaxCategory) => {
            const values = breakdown.categories[category];
            return (
              <div
                className="mt-1 flex justify-between gap-4"
                key={category}
              >
                <span>
                  {category === "STANDARD_16"
                    ? `${taxCategoryLabel(category, standardVatRateBps)} taxable base`
                    : `${taxCategoryLabel(category, standardVatRateBps)} supplies`}
                </span>
                <span>{formatCents(values.baseCents)}</span>
              </div>
            );
          })}
          {hasTaxableSupplies ? (
            <div className="mt-1 flex justify-between gap-4">
              <span>
                VAT ({formatVatRateBps(standardVatRateBps)},{" "}
                {vatPricingMode === "TAX_INCLUSIVE" ? "included" : "added"})
              </span>
              <span>{formatCents(breakdown.taxAmountCents)}</span>
            </div>
          ) : (
            <p className="mt-2 text-slate-600">
              VAT exempt / zero-rated supplies; no VAT charged.
            </p>
          )}
        </>
      )}
      <p className="mt-2 border-t border-slate-200 pt-2 text-[10px] leading-4 text-slate-600">
        This document is not a KRA eTIMS tax invoice. Official KRA eTIMS tax
        invoices for corporate and tax-deduction purposes are issued separately
        under the company tax compliance procedure.
      </p>
    </section>
  );
}
