"use client";

import { useRef, useState } from "react";
import { Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SmartPromptBanner } from "@/components/ui/SmartPromptBanner";
import { formatKes } from "@/lib/format";
import {
  calculateQuoteServicePresetRateCents,
  QUOTE_SERVICE_PRESETS,
  type QuoteServicePresetId,
} from "@/lib/quote-presets";
import {
  calculateSuggestedInstallationFeeCents,
  quoteLinesInputSchema,
  type QuoteLineInput,
} from "@/lib/quote-items";
import {
  calculateTaxBreakdown,
  formatVatRateBps,
  TAX_CATEGORIES,
  type TaxCategory,
  type VatPricingMode,
} from "@/lib/tax";

type CatalogProduct = {
  sku: string;
  name: string;
  category: string;
  taxCategory: TaxCategory;
  stockCount: number;
  priceCents: number;
};

type ProductDraftLine = {
  id: number;
  type: "PRODUCT";
  sku: string;
  quantity: string;
};

type ServiceDraftLine = {
  id: number;
  type: "SERVICE";
  description: string;
  quantity: string;
  unitPrice: string;
  taxCategory: TaxCategory;
  presetId: QuoteServicePresetId | null;
  autoRate: boolean;
};

type DraftLine = ProductDraftLine | ServiceDraftLine;

function toDraftLines(items: QuoteLineInput[]): DraftLine[] {
  return items.map((item, index) =>
    item.type === "PRODUCT"
      ? {
          id: index,
          type: "PRODUCT",
          sku: item.sku,
          quantity: String(item.quantity),
        }
      : {
          id: index,
          type: "SERVICE",
          description: item.description,
          quantity: String(item.quantity),
          unitPrice: item.unitPrice,
          taxCategory: item.taxCategory,
          presetId: null,
          autoRate: false,
        },
  );
}

function formatCentsAsMoney(cents: number): string {
  const whole = Math.floor(cents / 100);
  const fraction = String(cents % 100).padStart(2, "0");
  return `${whole}.${fraction}`;
}

function servicePriceCents(
  line: ServiceDraftLine,
  equipmentSubtotalCents: number,
): number {
  return line.autoRate && line.presetId
    ? calculateQuoteServicePresetRateCents(equipmentSubtotalCents)
    : moneyToCents(line.unitPrice);
}

function servicePriceInput(
  line: ServiceDraftLine,
  equipmentSubtotalCents: number,
): string {
  return line.autoRate && line.presetId
    ? formatCentsAsMoney(
        calculateQuoteServicePresetRateCents(equipmentSubtotalCents),
      )
    : line.unitPrice;
}

function serializeLines(
  lines: DraftLine[],
  equipmentSubtotalCents: number,
): string {
  return JSON.stringify(
    lines.map((line) =>
      line.type === "PRODUCT"
        ? {
            type: line.type,
            sku: line.sku,
            quantity: Number(line.quantity),
          }
        : {
            type: line.type,
            description: line.description,
            quantity: Number(line.quantity),
            unitPrice: servicePriceInput(line, equipmentSubtotalCents).trim(),
            taxCategory: line.taxCategory,
          },
    ),
    null,
    2,
  );
}

function moneyToCents(value: string): number {
  const normalized = value.trim();
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(normalized)) {
    return 0;
  }
  const [whole, fraction = ""] = normalized.split(".");
  return Number(whole) * 100 + Number(`${fraction}00`.slice(0, 2));
}

function productSubtotalForInputCents(
  items: QuoteLineInput[],
  products: CatalogProduct[],
): number {
  return items.reduce((total, item) => {
    if (item.type !== "PRODUCT") {
      return total;
    }
    const product = products.find((candidate) => candidate.sku === item.sku);
    return product ? total + product.priceCents * item.quantity : total;
  }, 0);
}

function quantityValue(value: string): number {
  const quantity = Number(value);
  return Number.isInteger(quantity) && quantity > 0 && quantity <= 99
    ? quantity
    : 0;
}

function emptyProductLine(id: number): ProductDraftLine {
  return { id, type: "PRODUCT", sku: "", quantity: "1" };
}

function emptyServiceLine(id: number): ServiceDraftLine {
  return {
    id,
    type: "SERVICE",
    description: "",
    quantity: "1",
    unitPrice: "0.00",
    taxCategory: "STANDARD_16",
    presetId: null,
    autoRate: false,
  };
}

export function QuoteLineItemBuilder({
  products,
  initialItems,
  initialInstallationFee,
  initialInstallationFeeTaxCategory,
  vatEnabled,
  vatPricingMode,
  standardVatRateBps,
  allowServices,
}: {
  products: CatalogProduct[];
  initialItems: QuoteLineInput[];
  initialInstallationFee: string;
  initialInstallationFeeTaxCategory: TaxCategory;
  vatEnabled: boolean;
  vatPricingMode: VatPricingMode;
  standardVatRateBps: number;
  allowServices: boolean;
}) {
  const nextId = useRef(initialItems.length);
  const [lines, setLines] = useState<DraftLine[]>(() =>
    initialItems.length ? toDraftLines(initialItems) : [emptyProductLine(0)],
  );
  const [installationFee, setInstallationFee] = useState(
    initialInstallationFee,
  );
  const [installationFeeTaxCategory, setInstallationFeeTaxCategory] =
    useState(initialInstallationFeeTaxCategory);
  const [installationFeeMode, setInstallationFeeMode] = useState<
    "AUTO" | "MANUAL"
  >(() => {
    const initialSuggestion = calculateSuggestedInstallationFeeCents(
      productSubtotalForInputCents(initialItems, products),
    );
    return moneyToCents(initialInstallationFee) === initialSuggestion
      ? "AUTO"
      : "MANUAL";
  });
  const [productSearch, setProductSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [advancedJson, setAdvancedJson] = useState<string | null>(null);
  const [advancedError, setAdvancedError] = useState("");

  function newId(): number {
    nextId.current += 1;
    return nextId.current;
  }

  function updateProductLine(
    id: number,
    patch: Partial<Pick<ProductDraftLine, "sku" | "quantity">>,
  ) {
    setLines((current) =>
      current.map((line) =>
        line.id === id && line.type === "PRODUCT"
          ? { ...line, ...patch }
          : line,
      ),
    );
    setAdvancedJson(null);
    setAdvancedError("");
  }

  function updateServiceLine(
    id: number,
    patch: Partial<
      Pick<
        ServiceDraftLine,
        | "description"
        | "quantity"
        | "unitPrice"
        | "taxCategory"
        | "presetId"
        | "autoRate"
      >
    >,
  ) {
    setLines((current) =>
      current.map((line) =>
        line.id === id && line.type === "SERVICE"
          ? { ...line, ...patch }
          : line,
      ),
    );
    setAdvancedJson(null);
    setAdvancedError("");
  }

  function applyServicePreset(id: number, presetId: string) {
    const preset = QUOTE_SERVICE_PRESETS.find(
      (candidate) => candidate.id === presetId,
    );
    if (!preset) {
      updateServiceLine(id, { presetId: null, autoRate: false });
      return;
    }

    const unitPrice = formatCentsAsMoney(
      calculateQuoteServicePresetRateCents(productTotalCents),
    );
    updateServiceLine(id, {
      description: preset.description,
      presetId: preset.id,
      autoRate: true,
      unitPrice,
    });
  }

  function removeLine(id: number) {
    setLines((current) => current.filter((line) => line.id !== id));
    setAdvancedJson(null);
    setAdvancedError("");
  }

  function updateAdvancedJson(value: string) {
    setAdvancedJson(value);
    let jsonValue: unknown;
    try {
      jsonValue = JSON.parse(value);
    } catch {
      setAdvancedError("Advanced JSON must be valid JSON.");
      return;
    }

    const parsed = quoteLinesInputSchema.safeParse(jsonValue);
    if (!parsed.success) {
      setAdvancedError(
        parsed.error.issues[0]?.message ?? "Line items are not valid.",
      );
      return;
    }
    if (
      !allowServices &&
      parsed.data.some((item) => item.type === "SERVICE")
    ) {
      setAdvancedError(
        "Custom service lines require an Operations Manager or Super Admin.",
      );
      return;
    }
    setAdvancedError("");
    setLines(
      parsed.data.map((item) => {
        const id = newId();
        return item.type === "PRODUCT"
          ? {
              id,
              type: "PRODUCT",
              sku: item.sku,
              quantity: String(item.quantity),
            }
          : {
              id,
              type: "SERVICE",
              description: item.description,
              quantity: String(item.quantity),
              unitPrice: item.unitPrice,
              taxCategory: item.taxCategory,
              presetId: null,
              autoRate: false,
            };
      }),
    );
  }

  const categories = Array.from(
    products.reduce((categoryMap, product) => {
      const label = product.category.trim() || "Other";
      const key = label.toLocaleLowerCase();
      if (!categoryMap.has(key)) {
        categoryMap.set(key, label);
      }
      return categoryMap;
    }, new Map<string, string>()),
    ([key, label]) => ({ key, label }),
  ).sort((left, right) => left.label.localeCompare(right.label));
  const normalizedSearch = productSearch.trim().toLocaleLowerCase();
  const filteredProducts = products.filter((product) => {
    const productCategory =
      product.category.trim().toLocaleLowerCase() || "other";
    const matchesCategory =
      selectedCategory === "all" || productCategory === selectedCategory;
    const matchesSearch =
      !normalizedSearch ||
      [product.sku, product.name, product.category].some((value) =>
        value.toLocaleLowerCase().includes(normalizedSearch),
      );
    return matchesCategory && matchesSearch;
  });
  const productTotalCents = lines.reduce((total, line) => {
    if (line.type !== "PRODUCT") {
      return total;
    }
    const product = products.find((candidate) => candidate.sku === line.sku);
    return product
      ? total + product.priceCents * quantityValue(line.quantity)
      : total;
  }, 0);
  const serviceTotalCents = lines.reduce(
    (total, line) =>
      line.type === "SERVICE"
        ? total +
          servicePriceCents(line, productTotalCents) *
            quantityValue(line.quantity)
        : total,
    0,
  );
  const lineItemsJson = serializeLines(lines, productTotalCents);
  const submittedItemsJson = advancedJson ?? lineItemsJson;
  const suggestedInstallationFeeCents =
    calculateSuggestedInstallationFeeCents(productTotalCents);
  const installationFeeCents =
    allowServices && installationFeeMode === "MANUAL"
      ? moneyToCents(installationFee)
      : suggestedInstallationFeeCents;
  const installationFeeValue =
    allowServices && installationFeeMode === "MANUAL"
      ? installationFee
      : formatCentsAsMoney(suggestedInstallationFeeCents);
  const taxLines = lines.flatMap((line) => {
    const quantity = quantityValue(line.quantity);
    if (line.type === "PRODUCT") {
      const product = products.find((candidate) => candidate.sku === line.sku);
      return product
        ? [
            {
              amountCents: product.priceCents * quantity,
              taxCategory: product.taxCategory,
            },
          ]
        : [];
    }
    return [
      {
        amountCents: servicePriceCents(line, productTotalCents) * quantity,
        taxCategory: line.taxCategory,
      },
    ];
  });
  taxLines.push({
    amountCents: installationFeeCents,
    taxCategory: installationFeeTaxCategory,
  });
  const taxBreakdown = calculateTaxBreakdown(
    taxLines,
    vatEnabled,
    vatPricingMode,
    standardVatRateBps,
  );

  return (
    <section aria-labelledby="quote-items-heading" className="grid gap-4">
      <input name="itemsJson" type="hidden" value={submittedItemsJson} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3
            className="text-sm font-semibold text-slate-800"
            id="quote-items-heading"
          >
            Quoted line items
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Product prices come from the active catalog. Stock is shown for
            reference and checked again during order processing.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={lines.length >= 50}
            onClick={() => {
              setLines((current) => [...current, emptyProductLine(newId())]);
              setAdvancedJson(null);
              setAdvancedError("");
            }}
            size="sm"
            type="button"
            variant="outline"
          >
            <Plus aria-hidden="true" />
            Add product
          </Button>
          {allowServices ? (
            <Button
              disabled={lines.length >= 50}
              onClick={() => {
                setLines((current) => [...current, emptyServiceLine(newId())]);
                setAdvancedJson(null);
                setAdvancedError("");
              }}
              size="sm"
              type="button"
              variant="outline"
            >
              <Plus aria-hidden="true" />
              Add service
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
        <label className="grid gap-1 text-xs font-semibold text-slate-600">
          Search active products
          <span className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
            />
            <Input
              className="bg-white pl-9"
              onChange={(event) => setProductSearch(event.currentTarget.value)}
              placeholder="Search SKU, product name, or category"
              type="search"
              value={productSearch}
            />
          </span>
        </label>
        <div
          aria-label="Filter products by category"
          className="flex flex-wrap gap-2"
          role="group"
        >
          <button
            aria-pressed={selectedCategory === "all"}
            className={
              selectedCategory === "all"
                ? "rounded-full bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white"
                : "rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            }
            onClick={() => setSelectedCategory("all")}
            type="button"
          >
            All ({products.length})
          </button>
          {categories.map((category) => (
            <button
              aria-pressed={selectedCategory === category.key}
              className={
                selectedCategory === category.key
                  ? "rounded-full bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white"
                  : "rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              }
              key={category.key}
              onClick={() => setSelectedCategory(category.key)}
              type="button"
            >
              {category.label} (
              {
                products.filter(
                  (product) =>
                    (product.category.trim().toLocaleLowerCase() || "other") ===
                    category.key,
                ).length
              }
              )
            </button>
          ))}
        </div>
        <p aria-live="polite" className="text-xs text-slate-600">
          {filteredProducts.length} of {products.length} active products match.
        </p>
        {products.length > 0 && filteredProducts.length === 0 ? (
          <p className="text-sm text-slate-700">
            No active products match that search and category. Change the
            filters to see more products.
          </p>
        ) : null}
      </div>

      {lines.length ? (
        <div className="grid gap-3">
          {lines.map((line, index) => {
            if (line.type === "SERVICE" && !allowServices) {
              return (
                <div
                  className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"
                  key={line.id}
                >
                  An Operations-priced service line is on this draft. Ask an
                  Operations Manager to edit its pricing.
                </div>
              );
            }
            if (line.type === "SERVICE") {
              const quantity = quantityValue(line.quantity);
              const lineTotal =
                servicePriceCents(line, productTotalCents) * quantity;
              return (
                <fieldset
                  className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-[minmax(9rem,1fr)_minmax(9rem,1fr)_6rem_8rem_9rem_auto]"
                  key={line.id}
                >
                  <legend className="px-1 text-xs font-semibold text-slate-500">
                    Service {index + 1}
                  </legend>
                  <label className="grid gap-1 text-xs font-semibold text-slate-600">
                    Quick preset
                    <select
                      className="h-9 min-w-0 rounded-md border border-input bg-white px-3 text-sm font-normal text-slate-800"
                      onChange={(event) =>
                        applyServicePreset(line.id, event.currentTarget.value)
                      }
                      value={line.presetId ?? ""}
                    >
                      <option value="">Custom service</option>
                      {QUOTE_SERVICE_PRESETS.map((preset) => (
                        <option key={preset.id} value={preset.id}>
                          {preset.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1 text-xs font-semibold text-slate-600">
                    Description
                    <Input
                      autoComplete="off"
                      maxLength={191}
                      minLength={2}
                      onChange={(event) =>
                        updateServiceLine(line.id, {
                          description: event.currentTarget.value,
                        })
                      }
                      required={advancedJson === null}
                      value={line.description}
                    />
                    {line.autoRate && line.presetId ? (
                      <span className="text-[11px] font-normal text-slate-500">
                        Rate is 20% of equipment subtotal and updates until
                        edited.
                      </span>
                    ) : null}
                  </label>
                  <label className="grid gap-1 text-xs font-semibold text-slate-600">
                    Quantity
                    <Input
                      max={99}
                      min={1}
                      onChange={(event) =>
                        updateServiceLine(line.id, {
                          quantity: event.currentTarget.value,
                        })
                      }
                      required={advancedJson === null}
                      step={1}
                      type="number"
                      value={line.quantity}
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-semibold text-slate-600">
                    Unit price (KES)
                    <Input
                      inputMode="decimal"
                      max="99999999.99"
                      min="0"
                      onChange={(event) =>
                        updateServiceLine(line.id, {
                          unitPrice: event.currentTarget.value,
                          autoRate: false,
                        })
                      }
                      required={advancedJson === null}
                      step="0.01"
                      type="number"
                      value={servicePriceInput(line, productTotalCents)}
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-semibold text-slate-600">
                    Tax category
                    <select
                      className="h-9 min-w-0 rounded-md border border-input bg-white px-2 text-sm font-normal text-slate-800"
                      onChange={(event) => {
                        const category = TAX_CATEGORIES.find(
                          (candidate) =>
                            candidate === event.currentTarget.value,
                        );
                        if (category) {
                          updateServiceLine(line.id, {
                            taxCategory: category,
                          });
                        }
                      }}
                      value={line.taxCategory}
                    >
                      {TAX_CATEGORIES.map((category) => (
                        <option key={category} value={category}>
                          {category.replaceAll("_", " ")}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="flex items-end justify-between gap-2 sm:flex-col sm:items-end">
                    <span className="pb-2 text-sm font-semibold text-slate-800">
                      {formatKes(lineTotal / 100)}
                    </span>
                    <Button
                      aria-label={`Remove service line ${index + 1}`}
                      onClick={() => removeLine(line.id)}
                      size="icon"
                      type="button"
                      variant="ghost"
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>
                </fieldset>
              );
            }

            const product = products.find(
              (candidate) => candidate.sku === line.sku,
            );
            const lineTotalCents = product
              ? product.priceCents * quantityValue(line.quantity)
              : 0;
            const selectedProduct = product;
            const selectedProductMatchesFilter =
              selectedProduct != null &&
              filteredProducts.some(
                (candidate) => candidate.sku === selectedProduct.sku,
              );
            const productOptions = filteredProducts;
            return (
              <fieldset
                className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-[minmax(14rem,1fr)_7rem_auto_auto]"
                key={line.id}
              >
                <legend className="px-1 text-xs font-semibold text-slate-500">
                  Product {index + 1}
                </legend>
                <label className="grid gap-1 text-xs font-semibold text-slate-600">
                  Active catalog product
                  <select
                    className="h-9 min-w-0 rounded-md border border-input bg-white px-3 text-sm font-normal text-slate-800"
                    onChange={(event) =>
                      updateProductLine(line.id, {
                        sku: event.currentTarget.value,
                      })
                    }
                    required={advancedJson === null}
                    value={line.sku}
                  >
                    <option value="">Select a product</option>
                    {line.sku && !selectedProduct ? (
                      <option disabled value={line.sku}>
                        {line.sku} · No longer active; remove this line
                      </option>
                    ) : null}
                    {selectedProduct && !selectedProductMatchesFilter ? (
                      <option value={selectedProduct.sku}>
                        {selectedProduct.sku} · {selectedProduct.name} · Stock{" "}
                        {selectedProduct.stockCount} ·{" "}
                        {selectedProduct.taxCategory.replaceAll("_", " ")} ·{" "}
                        {formatKes(selectedProduct.priceCents / 100)} (current
                        selection)
                      </option>
                    ) : null}
                    {productOptions.map((option) => (
                      <option key={option.sku} value={option.sku}>
                        {option.sku} · {option.name} · Stock {option.stockCount} ·{" "}
                        {option.taxCategory.replaceAll("_", " ")} ·{" "}
                        {formatKes(option.priceCents / 100)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-semibold text-slate-600">
                  Quantity
                  <Input
                    max={99}
                    min={1}
                    onChange={(event) =>
                      updateProductLine(line.id, {
                        quantity: event.currentTarget.value,
                      })
                    }
                    required={advancedJson === null}
                    step={1}
                    type="number"
                    value={line.quantity}
                  />
                </label>
                <div className="flex items-end justify-between gap-3 sm:flex-col sm:items-end">
                  <span className="pb-2 text-sm font-semibold text-slate-800">
                    {formatKes(lineTotalCents / 100)}
                  </span>
                  <Button
                    aria-label={`Remove product line ${index + 1}`}
                    onClick={() => removeLine(line.id)}
                    size="icon"
                    type="button"
                    variant="ghost"
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              </fieldset>
            );
          })}
        </div>
      ) : (
        <SmartPromptBanner
          description="Add catalog products or permitted services, or save this as an empty draft."
          title="This quote has no line items yet"
        />
      )}

      {products.length === 0 ? (
        <SmartPromptBanner
          description="Ask an Operations Manager to add active catalog products before quoting equipment."
          title="No active products in the catalog"
          variant="warning"
        />
      ) : null}

      <div className="grid gap-2 rounded-xl border border-emerald-100 bg-emerald-50 p-4 text-sm sm:grid-cols-2">
        <p className="flex justify-between gap-3">
          <span>Equipment items</span>
          <span className="font-semibold">{formatKes(productTotalCents / 100)}</span>
        </p>
        <p className="flex justify-between gap-3">
          <span>Custom service items</span>
          <span className="font-semibold">{formatKes(serviceTotalCents / 100)}</span>
        </p>
        {allowServices ? (
          <div className="grid gap-2 sm:col-span-2">
            <label className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-medium">Installation fee (KES)</span>
              <Input
                className="max-w-44 bg-white text-right"
                inputMode="decimal"
                max="99999999.99"
                min="0"
                name="installationFee"
                onChange={(event) => {
                  setInstallationFee(event.currentTarget.value);
                  setInstallationFeeMode("MANUAL");
                }}
                required
                step="0.01"
                type="number"
                value={installationFeeValue}
              />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs leading-5 text-emerald-900">
                {installationFeeMode === "AUTO"
                  ? "Auto rate: 10% of catalog product subtotal; service lines are excluded."
                  : "Manual Operations override. Use Auto-calculate to restore the 10% rate."}
              </p>
              <Button
                onClick={() => {
                  setInstallationFeeMode("AUTO");
                  setInstallationFee(
                    formatCentsAsMoney(suggestedInstallationFeeCents),
                  );
                }}
                size="sm"
                type="button"
                variant="outline"
              >
                Auto-calculate
              </Button>
            </div>
            <label className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-medium">Installation tax category</span>
              <select
                className="h-9 rounded-md border border-input bg-white px-3 text-sm"
                name="installationFeeTaxCategory"
                onChange={(event) => {
                  const category = TAX_CATEGORIES.find(
                    (candidate) => candidate === event.currentTarget.value,
                  );
                  if (category) {
                    setInstallationFeeTaxCategory(category);
                  }
                }}
                value={installationFeeTaxCategory}
              >
                {TAX_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : (
          <>
            <input
              name="installationFee"
              type="hidden"
              value={installationFeeValue}
            />
            <input
              name="installationFeeTaxCategory"
              type="hidden"
              value="STANDARD_16"
            />
            <p className="text-xs leading-5 text-emerald-900 sm:col-span-2">
              Auto rate: 10% of catalog product subtotal; service lines are
              excluded.
            </p>
          </>
        )}
        <p className="flex justify-between gap-3 sm:col-span-2">
          <span>Installation fee</span>
          <span className="font-semibold">
            {formatKes(installationFeeCents / 100)}
            {allowServices
              ? ` · ${installationFeeMode === "AUTO" ? "Auto rate" : "Manual override"}`
              : " · Auto rate"}
          </span>
        </p>
        <p className="flex justify-between gap-3 sm:col-span-2">
          <span>
            VAT{" "}
            {vatEnabled
              ? vatPricingMode === "TAX_INCLUSIVE"
                ? `(${formatVatRateBps(standardVatRateBps)} included)`
                : `(${formatVatRateBps(standardVatRateBps)})`
              : "(disabled)"}
          </span>
          <span className="font-semibold">
            {formatKes(taxBreakdown.taxAmountCents / 100)}
          </span>
        </p>
        <p className="flex justify-between gap-3 border-t border-emerald-200 pt-2 font-bold sm:col-span-2">
          <span>Estimated quote total</span>
          <span>{formatKes(taxBreakdown.totalCents / 100)}</span>
        </p>
        <p className="text-xs leading-5 text-emerald-900 sm:col-span-2">
          Preview only. Product prices and all submitted line items are
          revalidated on the server when saved.
        </p>
      </div>

      <details className="rounded-xl border border-slate-200 bg-slate-50 p-3">
        <summary className="cursor-pointer text-sm font-semibold text-slate-700">
          Advanced JSON (optional)
        </summary>
        <div className="mt-3 grid gap-2">
          <p className="text-xs leading-5 text-slate-600">
            Use this only for inspection or pasting structured lines. Valid JSON
            updates the visual rows; malformed or unauthorized service lines
            will not be accepted by the server.
          </p>
          <textarea
            aria-label="Advanced quote line items JSON"
            className="min-h-36 rounded-md border border-input bg-white px-3 py-2 font-mono text-xs leading-5"
            maxLength={20000}
            onChange={(event) =>
              updateAdvancedJson(event.currentTarget.value)
            }
            value={advancedJson ?? lineItemsJson}
          />
          {advancedError ? (
            <p className="text-xs font-medium text-red-700" role="alert">
              {advancedError}
            </p>
          ) : null}
        </div>
      </details>
    </section>
  );
}
