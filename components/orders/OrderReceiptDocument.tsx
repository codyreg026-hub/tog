import Image from "next/image";
import Link from "next/link";
import { getConfiguredPaymentDetails } from "@/lib/payment-display";
import { PrintDocumentButton } from "@/components/orders/PrintDocumentButton";
import { TaxBreakdownSummary } from "@/components/documents/TaxBreakdownSummary";
import { epraLicenseDetails } from "@/lib/commercial-identity";
import type { SiteSettingsData } from "@/lib/site-settings";
import type { TaxBreakdown, TaxCategory, VatPricingMode } from "@/lib/tax";

export type OrderReceiptView = {
  orderNumber: string;
  receiptNumber: string | null;
  documentTitle: "Payment Receipt" | "Unpaid Proforma Invoice";
  documentBadgeLabel: "UNPAID / PROFORMA" | null;
  documentNotice: string | null;
  createdAtLabel: string;
  customerName: string;
  deliveryCounty: string;
  paymentMethod: "MPESA" | "CASH";
  paymentStatus:
    | "PAID"
    | "PENDING"
    | "REFUNDED"
    | "PARTIALLY_REFUNDED";
  paymentStatusLabel: string;
  vatEnabled: boolean;
  vatPricingMode: VatPricingMode;
  standardVatRateBps: number;
  etimsInvoiceNumber: string | null;
  etimsCreditNoteNumber: string | null;
  taxBreakdown: TaxBreakdown;
  paymentReference: string | null;
  paidAtLabel: string | null;
  totalKes: number;
  subtotalKes: number;
  installationDeliveryKes: number;
  otherServicesKes: number;
  items: {
    name: string;
    sku: string;
    section: "EQUIPMENT" | "BOS" | "SERVICES";
    itemType: "PRODUCT" | "KIT" | "SERVICE";
    quantity: number;
    unitPriceKes: number;
    lineTotalKes: number;
    taxCategory: TaxCategory;
    taxAmountKes: number;
  }[];
  refundedTotalKes: number;
  refunds: {
    amountKes: number;
    method: "MPESA" | "CASH";
    reference: string;
    createdAtLabel: string;
  }[];
  installationRecord: {
    commissioningStatus: string;
    commissionedAtLabel: string | null;
    handedOverAtLabel: string | null;
    warrantyStartAtLabel: string | null;
    warrantyEndAtLabel: string | null;
    warrantyNotes: string | null;
    handoverNotes: string | null;
    equipmentSerials: {
      equipmentType: "INVERTER" | "BATTERY" | "SOLAR_PANEL";
      serialNumber: string;
    }[];
  } | null;
};

const currency = new Intl.NumberFormat("en-KE", {
  style: "currency",
  currency: "KES",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function OrderReceiptDocument({
  order,
  siteSettings,
}: {
  order: OrderReceiptView;
  siteSettings: SiteSettingsData;
}) {
  const paymentDetails = getConfiguredPaymentDetails(
    siteSettings,
    order.paymentMethod,
  );
  const paymentStatusClasses = {
    PAID: "border-emerald-200 bg-emerald-50 text-emerald-800",
    PENDING: "border-amber-200 bg-amber-50 text-amber-800",
    REFUNDED: "border-rose-200 bg-rose-50 text-rose-800",
    PARTIALLY_REFUNDED: "border-orange-200 bg-orange-50 text-orange-800",
  }[order.paymentStatus];
  const epraDetails = epraLicenseDetails(siteSettings.epraLicenseNumber);
  const supportContacts = [
    siteSettings.supportPhone && `Phone: ${siteSettings.supportPhone}`,
    siteSettings.supportEmail && `Email: ${siteSettings.supportEmail}`,
  ].filter(Boolean);
  const totalPaidLabel =
    order.paymentStatus === "PENDING"
      ? "Total due"
      : order.paymentStatus === "REFUNDED" ||
          order.paymentStatus === "PARTIALLY_REFUNDED"
        ? "Total paid before refunds"
        : "Total paid";

  return (
    <>
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-6 print:hidden sm:px-6">
        <Link
          className="text-sm font-medium text-brand-ink underline underline-offset-4"
          href="/track"
        >
          Back to tracking
        </Link>
        <PrintDocumentButton />
      </div>

      <main
        aria-label={order.documentTitle}
        className="print-document-sheet order-print-sheet relative isolate mx-auto block max-w-4xl rounded-xl border border-slate-200 bg-white p-6 text-slate-950 shadow-sm sm:p-8 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none"
      >
        <div
          aria-hidden="true"
          className="print-document-watermark pointer-events-none absolute inset-0 z-0 flex select-none items-center justify-center opacity-[0.05]"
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

        <div className="print-document-content order-print-content relative z-10">
          <header className="print-avoid-break rounded-lg border border-slate-300 border-t-4 border-t-brand bg-white">
            <div className="flex items-center justify-between gap-4 px-3 py-2">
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
                  {order.documentTitle}
                </p>
                {order.documentBadgeLabel ? (
                  <span className="mt-1 inline-flex rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[9px] font-bold tracking-wide text-amber-900">
                    {order.documentBadgeLabel}
                  </span>
                ) : null}
                <p className="mt-1 text-xs text-slate-600">
                  {order.createdAtLabel}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-0.5 border-t border-slate-200 px-3 py-1.5 text-[9px] leading-4 text-slate-600">
              {epraDetails ? <span>EPRA: {epraDetails}</span> : null}
              {siteSettings.headOfficeAddress ? (
                <span>{siteSettings.headOfficeAddress}</span>
              ) : null}
              {siteSettings.supportPhone ? (
                <span>Phone: {siteSettings.supportPhone}</span>
              ) : null}
              {siteSettings.supportEmail ? (
                <span>Email: {siteSettings.supportEmail}</span>
              ) : null}
              {siteSettings.companyKraPin ? (
                <span>KRA PIN: {siteSettings.companyKraPin}</span>
              ) : null}
            </div>
          </header>

          <section className="print-avoid-break mt-4 grid grid-cols-2 gap-3 rounded-lg border border-slate-200 p-3 text-xs">
            {order.receiptNumber ? (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  Receipt #
                </p>
                <p className="mt-1 break-all font-semibold">
                  {order.receiptNumber}
                </p>
              </div>
            ) : null}
            {order.etimsInvoiceNumber ? (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  eTIMS invoice #
                </p>
                <p className="mt-1 break-all font-semibold">
                  {order.etimsInvoiceNumber}
                </p>
              </div>
            ) : null}
            {order.etimsCreditNoteNumber ? (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  eTIMS credit note #
                </p>
                <p className="mt-1 break-all font-semibold">
                  {order.etimsCreditNoteNumber}
                </p>
              </div>
            ) : null}
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Order reference
              </p>
              <p className="mt-1 font-semibold">{order.orderNumber}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Customer
              </p>
              <p className="mt-1 font-semibold">{order.customerName}</p>
              <p className="text-slate-600">{order.deliveryCounty}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Payment method
              </p>
              <p className="mt-1 font-semibold">
                {order.paymentMethod === "MPESA" ? "M-Pesa" : "Cash"}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Payment status
              </p>
              <span
                className={`mt-1 inline-flex rounded-full border px-2.5 py-1 text-[10px] font-semibold ${paymentStatusClasses}`}
              >
                {order.paymentStatusLabel}
              </span>
            </div>
            {order.paymentReference ? (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  {order.paymentMethod === "MPESA"
                    ? "M-Pesa receipt code"
                    : "Cash receipt / reference"}
                </p>
                <p className="mt-1 break-all font-semibold">
                  {order.paymentReference}
                </p>
              </div>
            ) : null}
            {order.paidAtLabel ? (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  Paid on
                </p>
                <p className="mt-1 font-semibold">{order.paidAtLabel}</p>
              </div>
            ) : null}
          </section>

          {paymentDetails ? (
            <section className="print-avoid-break mt-4 rounded-lg border border-slate-200 p-3 text-xs">
              <h2 className="font-bold">Payment details</h2>
              {paymentDetails.destination ? (
                <p className="mt-1">
                  M-Pesa Paybill / Till: {paymentDetails.destination}
                </p>
              ) : null}
              {paymentDetails.instructions ? (
                <p className="mt-1 whitespace-pre-line leading-5">
                  {paymentDetails.instructions}
                </p>
              ) : null}
            </section>
          ) : null}

          {order.refunds.length ? (
            <section className="print-avoid-break mt-4 rounded-lg border border-slate-200 p-3">
              <h2 className="text-sm font-bold">Refund history</h2>
              <ul className="mt-2 grid gap-2 text-xs">
                {order.refunds.map((refund) => (
                  <li
                    className="flex flex-wrap justify-between gap-x-4 border-t border-slate-100 pt-2"
                    key={`${refund.method}-${refund.reference}`}
                  >
                    <span>
                      {refund.method === "MPESA" ? "M-Pesa" : "Cash"} ·{" "}
                      {refund.reference} · {refund.createdAtLabel}
                    </span>
                    <span className="font-semibold">
                      {currency.format(refund.amountKes)}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 border-t border-slate-100 pt-2 text-right text-xs font-bold">
                Total refunded: {currency.format(order.refundedTotalKes)}
              </p>
            </section>
          ) : null}

          <section className="mt-4">
            <h2 className="mb-2 text-sm font-bold">Items</h2>
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-y border-slate-300 bg-slate-100 text-left">
                  <th className="px-2 py-1.5 font-semibold">Description</th>
                  <th className="px-2 py-1.5 font-semibold">SKU</th>
                  <th className="px-2 py-1.5 font-semibold">Type</th>
                  <th className="px-2 py-1.5 font-semibold">Tax class</th>
                  <th className="px-2 py-1.5 text-right font-semibold">Qty</th>
                  <th className="px-2 py-1.5 text-right font-semibold">
                    Unit price
                  </th>
                  <th className="px-2 py-1.5 text-right font-semibold">
                    Line total
                  </th>
                  <th className="px-2 py-1.5 text-right font-semibold">
                    Tax
                  </th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((item, index) => (
                  <tr
                    className="border-b border-slate-200"
                    key={`${item.name}-${index}`}
                  >
                    <td className="px-2 py-1.5 font-medium">{item.name}</td>
                    <td className="px-2 py-1.5">{item.sku}</td>
                    <td className="px-2 py-1.5">
                      {item.section === "BOS"
                        ? "BOS"
                        : item.section === "SERVICES"
                          ? "Service"
                          : item.itemType === "KIT"
                            ? "Solar kit"
                            : "Equipment"}
                    </td>
                    <td className="px-2 py-1.5 text-[10px]">
                      {item.taxCategory.replaceAll("_", " ")}
                    </td>
                    <td className="px-2 py-1.5 text-right">{item.quantity}</td>
                    <td className="px-2 py-1.5 text-right">
                      {currency.format(item.unitPriceKes)}
                    </td>
                    <td className="px-2 py-1.5 text-right font-semibold">
                      {currency.format(item.lineTotalKes)}
                    </td>
                    <td className="px-2 py-1.5 text-right">
                      {currency.format(item.taxAmountKes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {order.installationRecord ? (
            <section className="print-avoid-break mt-4 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
              <h2 className="text-sm font-bold">
                Installation commissioning &amp; warranty
              </h2>
              <p className="mt-1 text-xs text-slate-700">
                Status: {order.installationRecord.commissioningStatus.replaceAll("_", " ")}
                {order.installationRecord.commissionedAtLabel
                  ? ` · Commissioned ${order.installationRecord.commissionedAtLabel}`
                  : ""}
                {order.installationRecord.handedOverAtLabel
                  ? ` · Handed over ${order.installationRecord.handedOverAtLabel}`
                  : ""}
              </p>
              {order.installationRecord.warrantyStartAtLabel ||
              order.installationRecord.warrantyEndAtLabel ? (
                <p className="mt-1 text-xs text-slate-700">
                  Warranty period:{" "}
                  {order.installationRecord.warrantyStartAtLabel ?? "Not recorded"} –{" "}
                  {order.installationRecord.warrantyEndAtLabel ?? "Not recorded"}
                </p>
              ) : null}
              {order.installationRecord.equipmentSerials.length > 0 ? (
                <ul className="mt-2 grid gap-1 text-xs sm:grid-cols-2">
                  {order.installationRecord.equipmentSerials.map((equipment) => (
                    <li key={`${equipment.equipmentType}-${equipment.serialNumber}`}>
                      {equipment.equipmentType.replaceAll("_", " ")} serial:{" "}
                      <span className="font-mono">{equipment.serialNumber}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
              {order.installationRecord.warrantyNotes ? (
                <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-slate-700">
                  Warranty notes: {order.installationRecord.warrantyNotes}
                </p>
              ) : null}
              {order.installationRecord.handoverNotes ? (
                <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-700">
                  Handover notes: {order.installationRecord.handoverNotes}
                </p>
              ) : null}
            </section>
          ) : null}

          <section className="print-avoid-break ml-auto mt-3 w-full max-w-sm rounded-lg border border-slate-200 border-t-2 border-t-brand p-3">
            <h2 className="mb-2 text-sm font-bold">Totals</h2>
            <div className="flex justify-between gap-4 text-xs">
              <span>Subtotal</span>
              <span>{currency.format(order.subtotalKes)}</span>
            </div>
            {order.installationDeliveryKes > 0 ? (
              <div className="mt-1 flex justify-between gap-4 text-xs">
                <span>Installation / delivery</span>
                <span>{currency.format(order.installationDeliveryKes)}</span>
              </div>
            ) : null}
            {order.otherServicesKes > 0 ? (
              <div className="mt-1 flex justify-between gap-4 text-xs">
                <span>Other services</span>
                <span>{currency.format(order.otherServicesKes)}</span>
              </div>
            ) : null}
            <TaxBreakdownSummary
              breakdown={order.taxBreakdown}
              vatEnabled={order.vatEnabled}
              vatPricingMode={order.vatPricingMode}
              standardVatRateBps={order.standardVatRateBps}
            />
            {order.refundedTotalKes > 0 ? (
              <>
                <div className="mt-2 flex justify-between gap-4 border-t border-slate-200 pt-2 text-xs">
                  <span>Total refunded</span>
                  <span>{currency.format(order.refundedTotalKes)}</span>
                </div>
                <div className="mt-1 flex justify-between gap-4 text-xs">
                  <span>Net paid after refunds</span>
                  <span>
                    {currency.format(
                      Math.max(0, order.totalKes - order.refundedTotalKes),
                    )}
                  </span>
                </div>
              </>
            ) : null}
            <div className="mt-2 flex justify-between gap-4 border-t border-slate-200 pt-2 text-sm font-bold">
              <span>{totalPaidLabel}</span>
              <span>{currency.format(order.totalKes)}</span>
            </div>
            {order.documentNotice ? (
              <p className="mt-2 text-[10px] leading-4 text-slate-600">
                {order.documentNotice}
              </p>
            ) : null}
          </section>

          <footer className="print-avoid-break mt-5 rounded-lg border border-slate-200 p-3 text-[10px] leading-4 text-slate-600">
            <p className="font-semibold text-slate-800">
              Customer support
              {supportContacts.length ? ` · ${supportContacts.join(" · ")}` : ""}
            </p>
            <p className="mt-1">
              Warranty: {siteSettings.warrantyHighlightText}
            </p>
            <p className="mt-1">
              Returns and refunds are assessed under the agreed order terms and
              applicable Kenyan law. See{" "}
              <Link className="underline underline-offset-2" href="/terms">
                Terms of Sale and Service
              </Link>
              .
            </p>
          </footer>
        </div>

        <div className="print-document-footer order-print-footer text-[10px] text-slate-600">
          <div className="print-document-footer-content">
            Order {order.orderNumber}
          </div>
        </div>
      </main>
    </>
  );
}
