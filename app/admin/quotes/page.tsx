import Link from "next/link";
import { FilePlus2 } from "lucide-react";
import { Prisma } from "@prisma/client";
import {
  convertAcceptedQuoteAction,
  markQuoteAcceptedAction,
  markQuoteSentAction,
  resendQuoteEmailAction,
  saveDraftQuoteAction,
} from "@/app/admin/quotes/actions";
import { AdminActionForm } from "@/components/admin/AdminActionForm";
import { QuoteLineItemBuilder } from "@/components/admin/QuoteLineItemBuilder";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SmartPromptBanner } from "@/components/ui/SmartPromptBanner";
import { formatKes } from "@/lib/format";
import { calculateSuggestedInstallationFeeCents } from "@/lib/quote-items";
import {
  isKenyanCounty,
  KENYA_COUNTIES,
} from "@/lib/kenya-counties";
import { prisma } from "@/lib/prisma";
import { hasMinRole } from "@/lib/roles";
import { createQuoteDocumentUrl } from "@/lib/quote-document-access";
import { getOrderDocumentPresentation } from "@/lib/order-receipt-policy";
import {
  parseStoredQuoteItems,
  type QuoteLineInput,
} from "@/lib/quote-items";
import type { TaxCategory, VatPricingMode } from "@/lib/tax";
import { requirePageCapability } from "@/lib/rbac";
import { getSiteSettings } from "@/lib/site-settings";

export const dynamic = "force-dynamic";

type QuoteFormData = {
  quoteId?: string;
  surveyId?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  county?: string;
  town?: string;
  installationFee?: string;
  installationFeeTaxCategory?: TaxCategory;
  validUntil?: string;
  notes?: string;
};

type CatalogOption = {
  sku: string;
  name: string;
  category: string;
  taxCategory: TaxCategory;
  stockCount: number;
  priceCents: number;
};

function QuoteFields({
  quote,
  products,
  initialItems,
  allowCustomPricing,
  vatEnabled,
  vatPricingMode,
  standardVatRateBps,
}: {
  quote?: QuoteFormData;
  products: CatalogOption[];
  initialItems: QuoteLineInput[];
  allowCustomPricing: boolean;
  vatEnabled: boolean;
  vatPricingMode: VatPricingMode;
  standardVatRateBps: number;
}) {
  const savedCounty = quote?.county;
  const legacyCountyHelpId = `legacy-county-help-${quote?.quoteId ?? "new"}`;
  const hasLegacyCounty = Boolean(
    savedCounty && !isKenyanCounty(savedCounty),
  );
  return (
    <>
      {quote?.quoteId ? (
        <input name="quoteId" type="hidden" value={quote.quoteId} />
      ) : null}
      {quote?.surveyId ? (
        <input name="surveyId" type="hidden" value={quote.surveyId} />
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Customer name
          <Input
            defaultValue={quote?.customerName}
            maxLength={191}
            minLength={2}
            name="customerName"
            required
          />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Customer email
          <Input
            defaultValue={quote?.customerEmail}
            maxLength={191}
            name="customerEmail"
            required
            type="email"
          />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Kenyan phone number
          <Input
            defaultValue={quote?.customerPhone}
            maxLength={32}
            name="customerPhone"
            required
          />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          County
          <select
            className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            defaultValue={isKenyanCounty(savedCounty) ? savedCounty : ""}
            aria-describedby={
              hasLegacyCounty ? legacyCountyHelpId : undefined
            }
            name="county"
            required
          >
            <option value="">Select a county</option>
            {KENYA_COUNTIES.map((county) => (
              <option key={county} value={county}>
                {county}
              </option>
            ))}
          </select>
          {hasLegacyCounty ? (
            <span
              className="text-xs font-normal text-amber-800"
              id={legacyCountyHelpId}
            >
              The saved county “{savedCounty}” is not in the current list.
              Select a county to continue.
            </span>
          ) : null}
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Town / estate
          <Input
            defaultValue={quote?.town}
            maxLength={191}
            minLength={2}
            name="town"
            required
          />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Valid until
          <Input
            defaultValue={quote?.validUntil}
            name="validUntil"
            required
            type="date"
          />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700 sm:col-span-2">
          Notes for the customer
          <textarea
            className="min-h-20 rounded-md border border-input bg-white px-3 py-2 text-sm"
            defaultValue={quote?.notes}
            maxLength={5000}
            name="notes"
          />
        </label>
      </div>
      <QuoteLineItemBuilder
        allowServices={allowCustomPricing}
        initialInstallationFee={quote?.installationFee ?? "0.00"}
        initialInstallationFeeTaxCategory={
          quote?.installationFeeTaxCategory ?? "STANDARD_16"
        }
        initialItems={initialItems}
        products={products}
        vatEnabled={vatEnabled}
        vatPricingMode={vatPricingMode}
        standardVatRateBps={standardVatRateBps}
      />
    </>
  );
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function normalizeWhatsAppPhone(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (/^254[17]\d{8}$/.test(digits)) {
    return digits;
  }
  if (/^0[17]\d{8}$/.test(digits)) {
    return `254${digits.slice(1)}`;
  }
  return null;
}

function quoteWhatsAppUrl(quote: {
  quoteNumber: string;
  customerPhone: string;
  total: { toString(): string };
  validUntil: Date;
  id: string;
}): string | null {
  const phone = normalizeWhatsAppPhone(quote.customerPhone);
  if (!phone) {
    return null;
  }
  const documentUrl = createQuoteDocumentUrl(quote.quoteNumber, quote.id);
  const message = [
    `Your quote ${quote.quoteNumber}`,
    `Total: ${formatKes(Number(quote.total.toString()))}`,
    `Valid until: ${formatDate(quote.validUntil)}`,
    `View or save the quote as PDF: ${documentUrl}`,
  ].join("\n");
  const url = new URL(`https://wa.me/${phone}`);
  url.searchParams.set("text", message);
  return url.toString();
}

function editableItems(itemsJson: string): QuoteLineInput[] {
  return parseStoredQuoteItems(itemsJson).map((line) =>
    line.type === "PRODUCT"
      ? { type: line.type, sku: line.sku, quantity: line.quantity }
      : {
          type: line.type,
          description: line.description,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          taxCategory: line.taxCategory ?? "STANDARD_16",
        },
  );
}

export default async function AdminQuotesPage({
  searchParams,
}: {
  searchParams: Promise<{ surveyId?: string | string[] }>;
}) {
  const actor = await requirePageCapability("quotes");
  const query = await searchParams;
  const surveyId =
    typeof query.surveyId === "string" && query.surveyId.length <= 191
      ? query.surveyId
      : "";
  const [quotes, products, survey, siteSettings] = await Promise.all([
    prisma.quote.findMany({
      include: {
        convertedOrder: {
          select: { orderNumber: true, receiptNumber: true, status: true },
        },
      },
      orderBy: { updatedAt: "desc" },
      take: 100,
    }),
    prisma.product.findMany({
      where: { deletedAt: null },
      select: {
        sku: true,
        name: true,
        category: true,
        taxCategory: true,
        stockCount: true,
        price: true,
      },
      orderBy: { name: "asc" },
    }),
    surveyId
      ? prisma.siteSurveyBooking.findFirst({
          where: {
            id: surveyId,
            status: { in: ["IN_PROGRESS", "COMPLETED"] },
          },
          select: {
            id: true,
            customerName: true,
            customerEmail: true,
            customerPhone: true,
            county: true,
            townOrEstate: true,
            recommendedInverterKva: true,
            recommendedBatteryKwh: true,
            recommendedSolarKw: true,
            customerCompletionSummary: true,
          },
        })
      : Promise.resolve(null),
    getSiteSettings(),
  ]);
  const allowCustomPricing = hasMinRole(actor.role, "OPERATIONS_MANAGER");
  const catalogProducts: CatalogOption[] = products.map((product) => ({
    sku: product.sku,
    name: product.name,
    category: product.category,
    taxCategory: product.taxCategory,
    stockCount: product.stockCount,
    priceCents: Math.round(Number(product.price) * 100),
  }));
  const defaultValidUntil = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const surveyNotes = survey
    ? [
        survey.recommendedInverterKva
          ? `Estimated inverter: ${Number(survey.recommendedInverterKva)} kVA`
          : null,
        survey.recommendedBatteryKwh
          ? `Estimated battery: ${Number(survey.recommendedBatteryKwh)} kWh`
          : null,
        survey.recommendedSolarKw
          ? `Estimated solar array: ${Number(survey.recommendedSolarKw)} kW`
          : null,
        survey.customerCompletionSummary
          ? `Survey summary: ${survey.customerCompletionSummary}`
          : null,
      ]
        .filter((line): line is string => Boolean(line))
        .join("\n")
    : "";

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-7">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-emerald-700">
          Sales desk
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
          Custom engineering quotes
        </h1>
        <p className="mt-2 max-w-3xl text-slate-600">
          Prepare a customer quote from catalog items and site requirements.
          Product prices are read from the catalog; custom services and
          installation fees are reserved for Operations Managers.
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(20rem,0.9fr)]">
        <Card className="border-emerald-100 bg-white" id="quote-builder">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <FilePlus2 aria-hidden="true" className="size-5 text-emerald-700" />
              {survey ? "Create quote from site survey" : "Create a quote"}
            </CardTitle>
            {survey ? (
              <p className="text-sm text-slate-600">
                Prefilled from an active survey. Contact and location details
                are re-read from the survey when saved.
              </p>
            ) : null}
          </CardHeader>
          <CardContent>
            <AdminActionForm
              action={saveDraftQuoteAction}
              className="gap-4"
              submitLabel="Save draft quote"
            >
              <QuoteFields
                allowCustomPricing={allowCustomPricing}
                initialItems={[]}
                products={catalogProducts}
                vatEnabled={siteSettings.vatEnabled}
                vatPricingMode={siteSettings.vatPricingMode}
                standardVatRateBps={siteSettings.standardVatRateBps}
                quote={{
                  surveyId: survey?.id,
                  customerName: survey?.customerName,
                  customerEmail: survey?.customerEmail,
                  customerPhone: survey?.customerPhone,
                  county: survey?.county,
                  town: survey?.townOrEstate,
                  validUntil: defaultValidUntil,
                  installationFee: "0.00",
                  notes: surveyNotes,
                }}
              />
            </AdminActionForm>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardHeader>
            <CardTitle className="text-lg">Active catalog SKUs</CardTitle>
            <p className="text-sm text-slate-600">
              Use these exact SKUs in product quote lines. Sales pricing is
              read-only and loaded from the catalog.
            </p>
          </CardHeader>
          <CardContent>
            <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
              {products.map((product) => (
                <li
                  className="flex flex-wrap justify-between gap-2 py-2 text-sm"
                  key={product.sku}
                >
                  <span>
                    <span className="font-mono text-xs text-slate-500">
                      {product.sku}
                    </span>
                    <span className="ml-2 text-slate-800">
                      {product.name} · {product.category} ·{" "}
                      {product.taxCategory.replaceAll("_", " ")} · Stock{" "}
                      {product.stockCount}
                    </span>
                  </span>
                  <span className="font-medium text-slate-700">
                    {formatKes(Number(product.price))}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <section aria-label="Quotes" className="mt-9 grid gap-4">
        <h2 className="text-xl font-bold text-slate-950">Recent quotes</h2>
        {quotes.map((quote) => {
          const storedLines = parseStoredQuoteItems(quote.itemsJson);
          const containsServiceLines = storedLines.some(
            (line) => line.type === "SERVICE",
          );
          const storedProductSubtotal = storedLines.reduce(
            (subtotal, line) =>
              line.type === "PRODUCT"
                ? subtotal.plus(
                    new Prisma.Decimal(line.unitPrice).mul(line.quantity),
                  )
                : subtotal,
            new Prisma.Decimal(0),
          );
          const suggestedInstallationFeeCents =
            calculateSuggestedInstallationFeeCents(
              Number(storedProductSubtotal.mul(100).toFixed(0)),
            );
          const usesAutomaticInstallationFee = quote.installationFee
            .mul(100)
            .eq(suggestedInstallationFeeCents);
          const canEditDraft =
            quote.status === "DRAFT" &&
            (allowCustomPricing ||
              (!containsServiceLines && usesAutomaticInstallationFee));
          const canShareDocument = ["SENT", "ACCEPTED"].includes(quote.status);
          const whatsappUrl = canShareDocument
            ? quoteWhatsAppUrl(quote)
            : null;
          return (
            <details
              className="rounded-2xl border border-slate-200 bg-white p-5"
              key={quote.id}
            >
            <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3">
              <span>
                <span className="block font-semibold text-slate-950">
                  {quote.quoteNumber} · {quote.customerName}
                </span>
                <span className="mt-1 block text-sm text-slate-500">
                  {quote.status} · {quote.customerEmail} · Valid until{" "}
                  {formatDate(quote.validUntil)}
                </span>
              </span>
              <span className="font-bold text-slate-900">
                {formatKes(Number(quote.total))}
              </span>
            </summary>
            <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 lg:grid-cols-[1fr_auto]">
              <div>
                {canEditDraft ? (
                  <AdminActionForm
                    action={saveDraftQuoteAction}
                    className="gap-4"
                    submitLabel="Save draft changes"
                  >
                    <QuoteFields
                      allowCustomPricing={allowCustomPricing}
                      initialItems={editableItems(quote.itemsJson)}
                      products={catalogProducts}
                      vatEnabled={siteSettings.vatEnabled}
                      vatPricingMode={siteSettings.vatPricingMode}
                      standardVatRateBps={siteSettings.standardVatRateBps}
                      quote={{
                        quoteId: quote.id,
                        surveyId: quote.surveyId ?? undefined,
                        customerName: quote.customerName,
                        customerEmail: quote.customerEmail,
                        customerPhone: quote.customerPhone,
                        county: quote.county,
                        town: quote.town,
                        installationFee: quote.installationFee.toFixed(2),
                        installationFeeTaxCategory:
                          quote.installationFeeTaxCategory,
                        validUntil: quote.validUntil.toISOString().slice(0, 10),
                        notes: quote.notes,
                      }}
                    />
                  </AdminActionForm>
                ) : quote.status === "DRAFT" ? (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                    This draft includes Operations-managed pricing. An
                    Operations Manager or Super Admin must edit it.
                  </p>
                ) : (
                  <>
                    <ul className="grid gap-1 text-sm text-slate-700">
                      {storedLines.map((line, index) => (
                        <li key={`${quote.id}-${index}`}>
                          {line.quantity} × {line.description} ·{" "}
                          {formatKes(Number(line.unitPrice) * line.quantity)}
                        </li>
                      ))}
                    </ul>
                    {quote.installationFee.gt(0) ? (
                      <p className="mt-2 text-sm text-slate-700">
                        Installation: {formatKes(Number(quote.installationFee))}
                      </p>
                    ) : null}
                    {quote.notes ? (
                      <p className="mt-3 whitespace-pre-line text-sm text-slate-600">
                        {quote.notes}
                      </p>
                    ) : null}
                  </>
                )}
              </div>
              <div className="grid content-start gap-3">
                {quote.status === "DRAFT" ? (
                  <AdminActionForm
                    action={markQuoteSentAction}
                    submitLabel="Mark as sent"
                  >
                    <input name="quoteId" type="hidden" value={quote.id} />
                    <p className="text-xs leading-5 text-slate-600">
                      Marking sent emails the quote document link and records
                      the delivery attempt. Share by WhatsApp separately.
                    </p>
                  </AdminActionForm>
                ) : null}
                <Button asChild size="sm" variant="outline">
                  <Link
                    href={`/quotes/${encodeURIComponent(quote.quoteNumber)}/document`}
                  >
                    View / Print PDF
                  </Link>
                </Button>
                {canShareDocument ? (
                  <div className="flex flex-wrap gap-2">
                    {whatsappUrl ? (
                      <Button asChild size="sm" variant="outline">
                        <a
                          href={whatsappUrl}
                          rel="noreferrer"
                          target="_blank"
                        >
                          Send via WhatsApp
                        </a>
                      </Button>
                    ) : (
                      <p className="self-center text-xs text-slate-500">
                        Add a valid Kenyan phone number to share on WhatsApp.
                      </p>
                    )}
                    <AdminActionForm
                      action={resendQuoteEmailAction}
                      submitLabel="Resend Quote Email"
                    >
                      <input name="quoteId" type="hidden" value={quote.id} />
                    </AdminActionForm>
                  </div>
                ) : null}
                {quote.status === "SENT" ? (
                  <AdminActionForm
                    action={markQuoteAcceptedAction}
                    submitLabel="Mark accepted"
                  >
                    <input name="quoteId" type="hidden" value={quote.id} />
                  </AdminActionForm>
                ) : null}
                {quote.status === "ACCEPTED" ? (
                  <AdminActionForm
                    action={convertAcceptedQuoteAction}
                    submitLabel="Convert to order"
                  >
                    <input name="quoteId" type="hidden" value={quote.id} />
                    <label className="grid gap-1 text-xs font-semibold text-slate-600">
                      Payment method
                      <select
                        className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm"
                        defaultValue="CASH"
                        name="paymentMethod"
                      >
                        <option value="CASH">Cash</option>
                        <option value="MPESA">M-Pesa</option>
                      </select>
                    </label>
                    <p className="text-xs leading-5 text-slate-600">
                      Conversion checks current stock. M-Pesa sends a payment
                      request to the customer; stock is deducted after payment.
                    </p>
                  </AdminActionForm>
                ) : null}
                {quote.status === "CONVERTED" &&
                quote.convertedOrder?.orderNumber &&
                getOrderDocumentPresentation(
                  quote.convertedOrder.status,
                  quote.convertedOrder.receiptNumber,
                  quote.convertedOrder.orderNumber,
                ) ? (
                  <Button asChild size="sm" variant="outline">
                    <Link
                      href={`/orders/${encodeURIComponent(quote.convertedOrder.orderNumber)}/receipt`}
                    >
                      {
                        getOrderDocumentPresentation(
                          quote.convertedOrder.status,
                          quote.convertedOrder.receiptNumber,
                          quote.convertedOrder.orderNumber,
                        )?.linkLabel
                      }
                    </Link>
                  </Button>
                ) : null}
                <p className="text-xs text-slate-500">
                  Subtotal {formatKes(Number(quote.subtotalKes))} · Installation{" "}
                  {formatKes(Number(quote.installationFee))}
                </p>
              </div>
            </div>
            </details>
          );
        })}
        {quotes.length === 0 ? (
          <SmartPromptBanner
            description="Create a draft quote above or start from an eligible site survey."
            primaryAction={{ href: "#quote-builder", label: "Create a quote" }}
            title="No quotes have been created yet"
          />
        ) : null}
      </section>
    </div>
  );
}
