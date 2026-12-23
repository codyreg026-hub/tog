import type { CustomerDataExport } from "@/lib/customer-data-export";
import { csvRow } from "@/lib/csv";
import { parseStoredQuoteItems } from "@/lib/quote-items";

export function createCustomerDataJson(
  data: CustomerDataExport,
  exportedAt = new Date(),
): string {
  return JSON.stringify({ exportedAt: exportedAt.toISOString(), data }, null, 2);
}

function dateValue(value: Date | null): string {
  return value?.toISOString() ?? "";
}

function moneyValue(value: { toFixed(decimalPlaces?: number): string }): string {
  return `KES ${value.toFixed(2)}`;
}

function record(
  type: string,
  reference: string,
  date: string,
  status: string,
  description: string,
  details: string,
  amount = "",
  paymentMethod = "",
  paymentReference = "",
): string {
  return csvRow([
    type,
    reference,
    date,
    status,
    description,
    details,
    amount,
    paymentMethod,
    paymentReference,
  ]);
}

export function createCustomerDataCsv(data: CustomerDataExport): string {
  const rows = [
    csvRow([
      "Record type",
      "Reference",
      "Date",
      "Status",
      "Description",
      "Details",
      "Amount (KES)",
      "Payment method",
      "Payment reference",
    ]),
    record(
      "Account",
      data.email,
      dateValue(data.createdAt),
      "Active",
      data.name,
      [
        `Email: ${data.email}`,
        `Phone: ${data.phone ?? "Not set"}`,
        `Privacy consent: ${dateValue(data.privacyConsentAt)}`,
        `Notice version: ${data.privacyNoticeVersion ?? "Not recorded"}`,
      ].join(" | "),
    ),
  ];

  for (const order of data.orders) {
    const paymentReference =
      order.mpesaReceiptNumber ?? order.cashReceiptReference ?? "";
    rows.push(
      record(
        "Order",
        order.orderNumber,
        dateValue(order.createdAt),
        order.status,
        "Order total",
        [
          `Receipt: ${order.receiptNumber ?? "Not issued"}`,
          `Customer: ${order.customerName}, ${order.customerEmail}, ${order.customerPhone}`,
          `Delivery: ${order.deliveryAddress}, ${order.deliveryCounty}`,
          `Paid: ${dateValue(order.paidAt) || "Not recorded"}`,
          `Subtotal: ${moneyValue(order.subtotalKes)}`,
          `VAT/Tax: ${moneyValue(order.vatAmountKes)}`,
          `Refunded: ${moneyValue(order.refundedTotal)}`,
          `eTIMS invoice: ${order.etimsInvoiceNumber ?? "Not recorded"}`,
          `eTIMS credit note: ${order.etimsCreditNoteNumber ?? "Not recorded"}`,
          `Tax summary: ${order.taxSummaryJson ?? "Not recorded"}`,
          `VAT enabled: ${order.vatEnabled ? "Yes" : "No"}; pricing mode: ${order.vatPricingMode}; prices include VAT: ${order.pricesIncludeVat ? "Yes" : "No"}; standard rate: ${order.standardVatRateBps} bps`,
          `Privacy consent: ${dateValue(order.privacyConsentAt)}; notice version: ${order.privacyNoticeVersion ?? "Not recorded"}`,
        ].join(" | "),
        moneyValue(order.total),
        order.paymentMethod,
        paymentReference,
      ),
    );

    for (const item of order.items) {
      const description =
        item.serviceDescription ??
        item.product?.name ??
        item.kit?.name ??
        item.itemType;
      const sku = item.product?.sku ? `; SKU: ${item.product.sku}` : "";
      rows.push(
        record(
          "Order item",
          order.orderNumber,
          dateValue(order.createdAt),
          order.status,
          `${item.quantity} x ${description}`,
          `Unit price: ${moneyValue(item.unitPrice)}${sku}; tax category: ${item.taxCategory}; line tax: ${moneyValue(item.taxAmount)}`,
        ),
      );
    }

    for (const refund of order.refunds) {
      rows.push(
        record(
          "Refund",
          order.orderNumber,
          dateValue(refund.requestedAt),
          refund.status,
          `Refund (${refund.reasonCode})`,
          [
            refund.reason,
            `Approved: ${dateValue(refund.approvedAt) || "Not approved"}`,
            `Rejection reason: ${refund.rejectionReason ?? "None"}`,
          ].join(" | "),
          moneyValue(refund.amount),
          refund.method,
          refund.reference,
        ),
      );
    }

    if (order.installationRecord) {
      const installation = order.installationRecord;
      rows.push(
        record(
          "Installation and warranty",
          order.orderNumber,
          dateValue(installation.commissionedAt),
          installation.commissioningStatus,
          "Commissioning and handover",
          [
            `Handed over: ${dateValue(installation.handedOverAt) || "Not recorded"}`,
            `Warranty: ${dateValue(installation.warrantyStartAt)} to ${dateValue(installation.warrantyEndAt)}`,
            `Warranty notes: ${installation.warrantyNotes ?? ""}`,
            `Handover notes: ${installation.handoverNotes ?? ""}`,
            ...installation.equipmentSerials.map(
              (serial) => `${serial.equipmentType} serial: ${serial.serialNumber}`,
            ),
          ].join(" | "),
        ),
      );
    }
  }

  for (const survey of data.siteSurveyBookings) {
    rows.push(
      record(
        "Site survey",
        survey.bookingReference,
        dateValue(survey.createdAt),
        survey.status,
        `${survey.propertyType} / ${survey.roofType}`,
        [
          `Customer: ${survey.customerName}, ${survey.customerEmail}, ${survey.customerPhone}`,
          `Location: ${survey.propertyAddress}, ${survey.townOrEstate}, ${survey.county}`,
          `Preferred date: ${dateValue(survey.preferredDate)}`,
          `Monthly bill: ${survey.monthlyBillKes ? moneyValue(survey.monthlyBillKes) : "Not provided"}`,
          `Recommended system: inverter ${survey.recommendedInverterKva ?? "n/a"} kVA; battery ${survey.recommendedBatteryKwh ?? "n/a"} kWh; solar ${survey.recommendedSolarKw ?? "n/a"} kW; kit ${survey.preferredKitSlug ?? "n/a"}`,
          `Customer notes: ${survey.notes ?? ""}`,
          `Completion summary: ${survey.customerCompletionSummary ?? ""}`,
          `Warranty status: ${survey.warrantyStatus ?? "Not recorded"}`,
          `Coordinates: ${survey.latitude ?? "n/a"}, ${survey.longitude ?? "n/a"} (${survey.coordinateSource}; accuracy ${survey.gpsAccuracyMeters ?? "n/a"} m)`,
          `Inspection photos: ${survey.inspectionPhotoUrls ?? "None"}`,
          `Privacy consent: ${dateValue(survey.privacyConsentAt)}; notice version: ${survey.privacyNoticeVersion ?? "Not recorded"}; location consent: ${dateValue(survey.locationConsentAt)}`,
        ].join(" | "),
      ),
    );
  }

  for (const quote of data.customerQuotes) {
    rows.push(
      record(
        "Quote",
        quote.quoteNumber,
        dateValue(quote.createdAt),
        quote.status,
        "Quote total",
        [
          `Customer: ${quote.customerName}, ${quote.customerEmail}, ${quote.customerPhone}`,
          `Location: ${quote.town}, ${quote.county}`,
          `Valid until: ${dateValue(quote.validUntil)}`,
          `Subtotal: ${moneyValue(quote.subtotalKes)}`,
          `Installation: ${moneyValue(quote.installationFee)}`,
          `VAT/Tax: ${moneyValue(quote.vatAmountKes)}`,
          `Tax summary: ${quote.taxSummaryJson ?? "Not recorded"}`,
          `Notes: ${quote.notes}`,
        ].join(" | "),
        moneyValue(quote.total),
      ),
    );
    for (const item of parseStoredQuoteItems(quote.itemsJson)) {
      rows.push(
        record(
          "Quote item",
          quote.quoteNumber,
          dateValue(quote.createdAt),
          quote.status,
          `${item.quantity} x ${item.description}${item.type === "PRODUCT" ? ` (SKU: ${item.sku})` : ""}`,
          `Unit price: KES ${item.unitPrice}; tax category: ${item.taxCategory ?? "Not recorded"}; line tax: KES ${item.taxAmount ?? "0.00"}`,
        ),
      );
    }
  }

  return rows.join("\r\n");
}
