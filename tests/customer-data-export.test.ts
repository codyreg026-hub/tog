import assert from "node:assert/strict";
import test from "node:test";
import { Prisma } from "@prisma/client";
import {
  createCustomerDataCsv,
  createCustomerDataJson,
} from "../lib/customer-data-export-format";
import type { CustomerDataExport } from "../lib/customer-data-export";

const createdAt = new Date("2026-12-15T10:00:00.000Z");
const decimal = (value: string) => new Prisma.Decimal(value);

const exportData = {
  name: '=HYPERLINK("https://example.invalid","Open")',
  email: "customer@example.com",
  phone: "254712345678",
  createdAt,
  privacyConsentAt: createdAt,
  privacyNoticeVersion: "2026-12-15",
  orders: [
    {
      orderNumber: "ORD-100",
      receiptNumber: "RCP-2026-ORD-100",
      createdAt,
      paidAt: createdAt,
      status: "PAID",
      paymentMethod: "MPESA",
      customerName: "Customer Name",
      customerEmail: "customer@example.com",
      customerPhone: "254712345678",
      deliveryAddress: "1 Example Road",
      deliveryCounty: "Nairobi",
      subtotalKes: decimal("100000.00"),
      vatAmountKes: decimal("16000.00"),
      taxSummaryJson: null,
      total: decimal("116000.00"),
      refundedTotal: decimal("0.00"),
      vatEnabled: true,
      vatPricingMode: "TAX_EXCLUSIVE",
      pricesIncludeVat: false,
      standardVatRateBps: 1600,
      mpesaReceiptNumber: "ABC123",
      cashReceiptReference: null,
      etimsInvoiceNumber: "INV-1",
      etimsCreditNoteNumber: null,
      privacyConsentAt: createdAt,
      privacyNoticeVersion: "2026-12-15",
      items: [
        {
          itemType: "PRODUCT",
          quantity: 2,
          unitPrice: decimal("50000.00"),
          taxCategory: "STANDARD_16",
          taxAmount: decimal("16000.00"),
          serviceDescription: null,
          product: { name: "Solar Panel", sku: "PANEL-1" },
          kit: null,
        },
      ],
      refunds: [
        {
          amount: decimal("1000.00"),
          method: "MPESA",
          reference: "RF-1",
          reasonCode: "CUSTOMER_REQUEST",
          reason: "Changed mind",
          status: "APPROVED",
          requestedAt: createdAt,
          approvedAt: createdAt,
          rejectionReason: null,
        },
      ],
      installationRecord: {
        commissioningStatus: "HANDED_OVER",
        commissionedAt: createdAt,
        handedOverAt: createdAt,
        warrantyStartAt: createdAt,
        warrantyEndAt: new Date("2031-12-15T10:00:00.000Z"),
        warrantyNotes: "Five-year equipment warranty",
        handoverNotes: "System handed over",
        equipmentSerials: [
          { equipmentType: "INVERTER", serialNumber: "INV-SERIAL-1" },
        ],
      },
    },
  ],
  siteSurveyBookings: [
    {
      bookingReference: "SUR-100",
      createdAt,
      customerName: "Customer Name",
      customerEmail: "customer@example.com",
      customerPhone: "254712345678",
      county: "Nairobi",
      townOrEstate: "Example Estate",
      propertyAddress: "1 Example Road",
      propertyType: "RESIDENTIAL",
      roofType: "IRON_SHEETS",
      preferredDate: createdAt,
      monthlyBillKes: decimal("12000.00"),
      recommendedInverterKva: decimal("5.00"),
      recommendedBatteryKwh: decimal("10.00"),
      recommendedSolarKw: decimal("5.00"),
      preferredKitSlug: "home-kit",
      notes: "Please call before arrival",
      customerCompletionSummary: "Assessment completed",
      warrantyStatus: "WARRANTY_REGISTERED",
      inspectionPhotoUrls: null,
      latitude: decimal("-1.2864"),
      longitude: decimal("36.8172"),
      coordinateSource: "MAP_PIN_SELECTED",
      gpsAccuracyMeters: 10,
      privacyConsentAt: createdAt,
      privacyNoticeVersion: "2026-12-15",
      locationConsentAt: createdAt,
      status: "COMPLETED",
    },
  ],
  customerQuotes: [
    {
      quoteNumber: "QTE-100",
      createdAt,
      updatedAt: createdAt,
      status: "SENT",
      customerName: "Customer Name",
      customerEmail: "customer@example.com",
      customerPhone: "254712345678",
      county: "Nairobi",
      town: "Example Estate",
      itemsJson: JSON.stringify([
        {
          type: "PRODUCT",
          productId: "product-1",
          sku: "PANEL-1",
          description: "Solar Panel",
          quantity: 2,
          unitPrice: "50000.00",
          taxCategory: "STANDARD_16",
          taxAmount: "16000.00",
        },
      ]),
      subtotalKes: decimal("100000.00"),
      installationFee: decimal("8500.00"),
      vatAmountKes: decimal("17360.00"),
      taxSummaryJson: null,
      total: decimal("125860.00"),
      notes: "Quote notes",
      validUntil: new Date("2027-01-15T10:00:00.000Z"),
    },
  ],
} satisfies CustomerDataExport;

test("customer CSV export contains readable account, order, survey, quote, and warranty rows", () => {
  const csv = createCustomerDataCsv(exportData);

  assert.match(csv, /"Record type","Reference","Date","Status"/);
  assert.match(csv, /"Order","ORD-100"/);
  assert.match(csv, /"Order item","ORD-100"/);
  assert.match(csv, /"Refund","ORD-100"/);
  assert.match(csv, /"Installation and warranty","ORD-100"/);
  assert.match(csv, /INV-SERIAL-1/);
  assert.match(csv, /"Site survey","SUR-100"/);
  assert.match(csv, /1 Example Road/);
  assert.match(csv, /Coordinates: -1\.2864, 36\.8172/);
  assert.match(csv, /"Quote","QTE-100"/);
  assert.match(csv, /"Quote item","QTE-100"/);
  assert.match(csv, /KES 116000\.00/);
  assert.match(csv, /"'=HYPERLINK/);
  assert.doesNotMatch(csv, /technicianNotes|private technician notes/i);
});

test("CSV escaping protects formulas and correctly quotes commas and embedded quotes", () => {
  const csv = createCustomerDataCsv(exportData);
  assert.match(csv, /"'=HYPERLINK\(""https:\/\/example\.invalid"",""Open""\)"/);
  assert.match(csv, /"Customer: Customer Name, customer@example\.com, 254712345678/);
});

test("JSON export remains machine-readable with account and linked records", () => {
  const json = createCustomerDataJson(exportData, createdAt);
  const parsed: unknown = JSON.parse(json);

  assert.match(json, /"exportedAt": "2026-12-15T10:00:00\.000Z"/);
  assert.match(json, /"orderNumber": "ORD-100"/);
  assert.match(json, /"bookingReference": "SUR-100"/);
  assert.match(json, /"quoteNumber": "QTE-100"/);
  assert.equal(parsed !== null && typeof parsed === "object", true);
});
