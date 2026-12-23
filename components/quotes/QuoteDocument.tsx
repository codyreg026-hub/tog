import Image from "next/image";
import Link from "next/link";
import { PrintDocumentButton } from "@/components/orders/PrintDocumentButton";
import { getConfiguredPaymentDetails } from "@/lib/payment-display";
import { epraLicenseDetails } from "@/lib/commercial-identity";
import type { SiteSettingsData } from "@/lib/site-settings";
import { TaxBreakdownSummary } from "@/components/documents/TaxBreakdownSummary";
import type { TaxBreakdown, TaxCategory, VatPricingMode } from "@/lib/tax";

type QuoteStatus =
  | "DRAFT"
  | "SENT"
  | "ACCEPTED"
  | "EXPIRED"
  | "CONVERTED"
  | "CANCELLED";

export type QuoteDocumentView = {
  quoteNumber: string;
  status: QuoteStatus;
  issuedAtLabel: string;
  validUntilLabel: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  county: string;
  town: string;
  items: {
    name: string;
    sku: string;
    type: "Equipment" | "Service";
    quantity: number;
    unitPriceKes: number;
    lineTotalKes: number;
    taxCategory: TaxCategory;
    taxAmountKes: number;
  }[];
  vatEnabled: boolean;
  vatPricingMode: VatPricingMode;
  standardVatRateBps: number;
  taxBreakdown: TaxBreakdown;
  subtotalKes: number;
  installationFeeKes: number;
  totalKes: number;
  notes: string;
};

const currency = new Intl.NumberFormat("en-KE", {
  style: "currency",
  currency: "KES",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const statusClasses: Record<QuoteStatus, string> = {
  DRAFT: "border-slate-300 bg-slate-100 text-slate-700",
  SENT: "border-sky-200 bg-sky-50 text-sky-800",
  ACCEPTED: "border-emerald-200 bg-emerald-50 text-emerald-800",
  EXPIRED: "border-amber-200 bg-amber-50 text-amber-900",
  CONVERTED: "border-violet-200 bg-violet-50 text-violet-800",
  CANCELLED: "border-rose-200 bg-rose-50 text-rose-800",
};

export function QuoteDocument({
  quote,
  siteSettings,
}: {
  quote: QuoteDocumentView;
  siteSettings: SiteSettingsData;
}) {
  const mpesaDetails = getConfiguredPaymentDetails(siteSettings, "MPESA");
  const cashDetails = getConfiguredPaymentDetails(siteSettings, "CASH");
  const epraDetails = epraLicenseDetails(siteSettings.epraLicenseNumber);

  return (
    <>
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-6 print:hidden sm:px-6">
        <Link
          className="text-sm font-medium text-brand-ink underline underline-offset-4"
          href="/"
        >
          Return to storefront
        </Link>
        <PrintDocumentButton />
      </div>

      <main
        aria-label="Custom engineering quote"
        className="print-document-sheet quote-print-sheet relative isolate mx-auto block max-w-4xl rounded-xl border border-slate-200 bg-white p-6 text-slate-950 shadow-sm sm:p-8 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none"
      >
        <div
          aria-hidden="true"
          className="print-document-watermark pointer-events-none absolute inset-0 z-0 flex select-none items-center justify-center opacity-[0.06]"
        >
          <div className="flex items-center gap-4 whitespace-nowrap text-brand">
            {siteSettings.logoUrl ? (
              <Image
                alt=""
                className="h-auto w-40 max-w-none object-contain"
                height={80}
                src={siteSettings.logoUrl}
                style={{ height: "auto", width: 160 }}
                unoptimized
                width={160}
              />
            ) : null}
            <span className="text-6xl font-black uppercase tracking-[0.2em]">
              {siteSettings.companyName}
            </span>
          </div>
        </div>

        <div className="print-document-content quote-print-content relative z-10">
          <header className="print-avoid-break rounded-lg border border-slate-300 border-t-4 border-t-brand bg-white">
            <div className="grid grid-cols-2 items-center gap-4 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                {siteSettings.logoUrl ? (
                  <Image
                    alt={`${siteSettings.companyName} logo`}
                    className="max-h-12 max-w-32 object-contain"
                    height={64}
                    src={siteSettings.logoUrl}
                    style={{ height: "auto", width: "auto" }}
                    unoptimized
                    width={160}
                  />
                ) : null}
                <div>
                  <h1 className="text-lg font-bold tracking-tight">
                    {siteSettings.companyName}
                  </h1>
                  <p className="text-xs text-slate-600">
                    {siteSettings.tagline}
                  </p>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-lg font-semibold leading-5 text-slate-900">
                  Engineering quotation
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Issued {quote.issuedAtLabel}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 border-t border-slate-200 px-3 py-2 text-[10px] leading-4 text-slate-600">
              {siteSettings.headOfficeAddress ? (
                <span>{siteSettings.headOfficeAddress}</span>
              ) : null}
              {epraDetails ? <span>EPRA: {epraDetails}</span> : null}
              {siteSettings.companyKraPin ? (
                <span>KRA PIN: {siteSettings.companyKraPin}</span>
              ) : null}
              {siteSettings.salesPhone ? (
                <span>Sales: {siteSettings.salesPhone}</span>
              ) : null}
              {siteSettings.supportPhone ? (
                <span>Support: {siteSettings.supportPhone}</span>
              ) : null}
              {siteSettings.supportEmail ? (
                <span>Email: {siteSettings.supportEmail}</span>
              ) : null}
            </div>
          </header>

          <section className="print-avoid-break mt-4 flex flex-wrap items-start justify-between gap-4 rounded-lg border border-slate-200 p-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Quote number
              </p>
              <p className="mt-1 text-lg font-bold">{quote.quoteNumber}</p>
              <span
                className={`mt-2 inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${statusClasses[quote.status]}`}
              >
                {quote.status}
              </span>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Valid until
              </p>
              <p className="mt-1 font-semibold">{quote.validUntilLabel}</p>
            </div>
          </section>

          <section className="print-avoid-break mt-4 grid gap-4 rounded-lg border border-slate-200 p-4 sm:grid-cols-2">
            <div>
              <h2 className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Prepared for
              </h2>
              <p className="mt-1 font-semibold">{quote.customerName}</p>
              <p className="break-all text-sm text-slate-600">
                {quote.customerEmail}
              </p>
              <p className="text-sm text-slate-600">{quote.customerPhone}</p>
            </div>
            <div>
              <h2 className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Installation location
              </h2>
              <p className="mt-1 font-semibold">{quote.town}</p>
              <p className="text-sm text-slate-600">{quote.county}</p>
            </div>
          </section>

          <section className="mt-5">
            <h2 className="mb-2 text-sm font-bold">Quoted items</h2>
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-y border-slate-300 bg-slate-100 text-left">
                  <th className="px-2 py-2 font-semibold">Description</th>
                  <th className="px-2 py-2 font-semibold">SKU / type</th>
                  <th className="px-2 py-2 font-semibold">Tax class</th>
                  <th className="px-2 py-2 text-right font-semibold">Qty</th>
                  <th className="px-2 py-2 text-right font-semibold">
                    Unit price
                  </th>
                  <th className="px-2 py-2 text-right font-semibold">
                    Line total
                  </th>
                  <th className="px-2 py-2 text-right font-semibold">Tax</th>
                </tr>
              </thead>
              <tbody>
                {quote.items.map((item, index) => (
                  <tr
                    className="border-b border-slate-200"
                    key={`${item.sku}-${index}`}
                  >
                    <td className="px-2 py-2 font-medium">{item.name}</td>
                    <td className="px-2 py-2">
                      {item.sku === "SERVICE" ? item.type : item.sku}
                    </td>
                    <td className="px-2 py-2 text-[10px]">
                      {item.taxCategory.replaceAll("_", " ")}
                    </td>
                    <td className="px-2 py-2 text-right">{item.quantity}</td>
                    <td className="px-2 py-2 text-right">
                      {currency.format(item.unitPriceKes)}
                    </td>
                    <td className="px-2 py-2 text-right font-semibold">
                      {currency.format(item.lineTotalKes)}
                    </td>
                    <td className="px-2 py-2 text-right">
                      {currency.format(item.taxAmountKes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="print-avoid-break ml-auto mt-4 w-full max-w-sm border-t-2 border-brand pt-3">
            <div className="flex justify-between gap-4 text-sm">
              <span>Subtotal</span>
              <span>{currency.format(quote.subtotalKes)}</span>
            </div>
            {quote.installationFeeKes > 0 ? (
              <div className="mt-2 flex justify-between gap-4 text-sm">
                <span>Installation fee</span>
                <span>{currency.format(quote.installationFeeKes)}</span>
              </div>
            ) : null}
            <TaxBreakdownSummary
              breakdown={quote.taxBreakdown}
              vatEnabled={quote.vatEnabled}
              vatPricingMode={quote.vatPricingMode}
              standardVatRateBps={quote.standardVatRateBps}
            />
            <div className="mt-3 flex justify-between gap-4 border-t border-slate-200 pt-3 text-base font-bold">
              <span>Total due</span>
              <span>{currency.format(quote.totalKes)}</span>
            </div>
          </section>

          {mpesaDetails || cashDetails ? (
            <section className="print-avoid-break mt-5 rounded-lg border border-slate-200 p-4">
              <h2 className="text-sm font-bold">Payment details</h2>
              {mpesaDetails ? (
                <div className="mt-2 text-sm leading-6 text-slate-700">
                  <p className="font-semibold">M-Pesa</p>
                  {mpesaDetails.destination ? (
                    <p>Paybill / Till: {mpesaDetails.destination}</p>
                  ) : null}
                  {mpesaDetails.instructions ? (
                    <p className="whitespace-pre-line">
                      {mpesaDetails.instructions}
                    </p>
                  ) : null}
                </div>
              ) : null}
              {cashDetails?.instructions ? (
                <div className="mt-3 text-sm leading-6 text-slate-700">
                  <p className="font-semibold">Cash</p>
                  <p className="whitespace-pre-line">
                    {cashDetails.instructions}
                  </p>
                </div>
              ) : null}
            </section>
          ) : null}

          {quote.notes ? (
            <section className="print-avoid-break mt-5 rounded-lg border border-slate-200 p-4">
              <h2 className="text-sm font-bold">Notes for the customer</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-700">
                {quote.notes}
              </p>
            </section>
          ) : null}

          <footer className="print-avoid-break mt-5 rounded-lg border border-slate-200 p-4 text-xs leading-5 text-slate-600">
            <p className="font-semibold text-slate-800">
              Customer support
              {[
                siteSettings.salesPhone && `Sales: ${siteSettings.salesPhone}`,
                siteSettings.supportPhone &&
                  `Support: ${siteSettings.supportPhone}`,
                siteSettings.supportEmail &&
                  `Email: ${siteSettings.supportEmail}`,
              ]
                .filter(Boolean)
                .map((contact) => ` · ${contact}`)
                .join("")}
            </p>
            <p className="mt-1">
              Warranty: {siteSettings.warrantyHighlightText}
            </p>
            <p className="mt-1">
              Returns and refunds are handled under the agreed terms of sale
              and service and applicable Kenyan law. See{" "}
              <Link className="underline underline-offset-2" href="/terms">
                Terms of Sale and Service
              </Link>
              .
            </p>
          </footer>

        </div>

        <div className="print-document-footer quote-print-footer text-[10px] text-slate-600">
          <div className="print-document-footer-content">
            {quote.quoteNumber} · {siteSettings.companyName}
          </div>
        </div>
      </main>
    </>
  );
}
