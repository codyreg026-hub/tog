import assert from "node:assert/strict";
import test from "node:test";
import {
  anonymizeCustomerAuditMetadata,
  anonymizedCustomerFields,
  anonymizedOrderFields,
  anonymizedQuoteFields,
  anonymizedSurveyFields,
  anonymizedUserFields,
  anonymizeStoredQuoteItems,
} from "../lib/customer-data-rights";
import {
  ANONYMIZED_CUSTOMER_NAME,
  createAnonymizedEmail,
  createPrivacyConsentFields,
  createSurveyConsentFields,
  PRIVACY_NOTICE_VERSION,
  privacyAcknowledgementSchema,
} from "../lib/customer-privacy";
import { parseStoredQuoteItems } from "../lib/quote-items";

test("privacy consent must be explicitly acknowledged and is versioned server-side", () => {
  assert.equal(privacyAcknowledgementSchema.safeParse(true).success, true);
  assert.equal(privacyAcknowledgementSchema.safeParse(false).success, false);
  assert.equal(privacyAcknowledgementSchema.safeParse(undefined).success, false);

  const acceptedAt = new Date("2026-12-15T10:00:00.000Z");
  assert.deepEqual(createPrivacyConsentFields(acceptedAt), {
    privacyConsentAt: acceptedAt,
    privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
  });
  assert.deepEqual(createSurveyConsentFields(acceptedAt, true), {
    privacyConsentAt: acceptedAt,
    privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
    locationConsentAt: acceptedAt,
  });
  assert.deepEqual(createSurveyConsentFields(acceptedAt, false), {
    privacyConsentAt: acceptedAt,
    privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
    locationConsentAt: null,
  });
});

test("anonymization removes customer contact fields while retaining quote values", () => {
  const email = createAnonymizedEmail("4c80e496-502a-48ef-9343-c2e587ca4d89");
  assert.match(email, /^privacy-[a-f0-9-]+@anonymized\.invalid$/);
  assert.deepEqual(anonymizedCustomerFields(email), {
    customerName: ANONYMIZED_CUSTOMER_NAME,
    customerEmail: email,
    customerPhone: "",
  });

  const redactedItems = parseStoredQuoteItems(
    anonymizeStoredQuoteItems(JSON.stringify([
        {
          type: "PRODUCT",
          productId: "product-1",
          sku: "INV-1",
          description: "Hybrid inverter",
          quantity: 1,
          unitPrice: "85000.00",
          taxCategory: "STANDARD_16",
          taxAmount: "11724.14",
        },
        {
          type: "SERVICE",
          description: "Install at Jane Doe's property",
          quantity: 1,
          unitPrice: "8500.00",
          taxCategory: "STANDARD_16",
          taxAmount: "1172.41",
        },
      ])),
  );
  assert.equal(redactedItems[0]?.description, "Hybrid inverter");
  assert.equal(redactedItems[0]?.unitPrice, "85000.00");
  assert.equal(redactedItems[1]?.description, "Service details removed");
  assert.equal(redactedItems[1]?.taxAmount, "1172.41");
});

test("anonymization scrubs linked contact and location data but preserves financial records", () => {
  const anonymousEmail = createAnonymizedEmail("4c80e496-502a-48ef-9343-c2e587ca4d89");
  const order = {
    customerId: "customer-1",
    customerName: "Jane Doe",
    customerEmail: "jane@example.com",
    customerPhone: "254712345678",
    deliveryAddress: "1 Example Road",
    deliveryCounty: "Nairobi",
    total: "116000.00",
    subtotalKes: "100000.00",
    vatAmountKes: "16000.00",
    taxSummaryJson: "[{\"category\":\"STANDARD_16\"}]",
    refundedTotal: "0.00",
    receiptNumber: "RCP-2026-ORD-1",
    mpesaReceiptNumber: "ABC123",
  };
  const anonymizedOrder = {
    ...order,
    ...anonymizedOrderFields(anonymousEmail),
  };
  assert.equal(anonymizedOrder.customerName, ANONYMIZED_CUSTOMER_NAME);
  assert.equal(anonymizedOrder.customerEmail, anonymousEmail);
  assert.equal(anonymizedOrder.customerPhone, "");
  assert.equal(anonymizedOrder.deliveryAddress, "");
  assert.equal(anonymizedOrder.deliveryCounty, "");
  assert.equal(anonymizedOrder.customerId, null);
  assert.equal(anonymizedOrder.total, order.total);
  assert.equal(anonymizedOrder.subtotalKes, order.subtotalKes);
  assert.equal(anonymizedOrder.vatAmountKes, order.vatAmountKes);
  assert.equal(anonymizedOrder.taxSummaryJson, order.taxSummaryJson);
  assert.equal(anonymizedOrder.receiptNumber, order.receiptNumber);
  assert.equal(anonymizedOrder.mpesaReceiptNumber, order.mpesaReceiptNumber);

  const survey = {
    customerId: "customer-1",
    customerName: "Jane Doe",
    customerEmail: "jane@example.com",
    customerPhone: "254712345678",
    county: "Nairobi",
    townOrEstate: "Example Estate",
    propertyAddress: "1 Example Road",
    notes: "Call me when outside",
    technicianNotes: "Gate code 2468",
    customerCompletionSummary: "Visited Jane at 1 Example Road",
    latitude: "-1.2864",
    longitude: "36.8172",
    inspectionPhotoUrls: "[\"https://res.cloudinary.com/example/image/upload/v1/site/photo.jpg\"]",
    locationConsentAt: new Date("2026-12-15T10:00:00.000Z"),
  };
  const anonymizedSurvey = {
    ...survey,
    ...anonymizedSurveyFields(anonymousEmail),
  };
  for (const key of [
    "customerName",
    "customerEmail",
    "customerPhone",
    "county",
    "townOrEstate",
    "propertyAddress",
    "notes",
    "technicianNotes",
    "customerCompletionSummary",
    "latitude",
    "longitude",
    "inspectionPhotoUrls",
  ] as const) {
    assert.ok(
      anonymizedSurvey[key] === "" ||
        anonymizedSurvey[key] === null ||
        anonymizedSurvey[key] === anonymousEmail ||
        anonymizedSurvey[key] === ANONYMIZED_CUSTOMER_NAME,
      `${key} should be removed`,
    );
  }
  assert.equal(anonymizedSurvey.customerId, null);
  assert.equal(anonymizedSurvey.locationConsentAt, null);

  const quote = {
    customerId: "customer-1",
    customerName: "Jane Doe",
    customerEmail: "jane@example.com",
    customerPhone: "254712345678",
    county: "Nairobi",
    town: "Example Estate",
    notes: "Install at Jane's home",
    itemsJson: JSON.stringify([
      {
        type: "SERVICE",
        description: "Install at Jane's home",
        quantity: 1,
        unitPrice: "8500.00",
      },
    ]),
    subtotalKes: "100000.00",
    vatAmountKes: "16000.00",
    total: "116000.00",
    status: "SENT",
  };
  const anonymizedQuote = {
    ...quote,
    ...anonymizedQuoteFields(quote.itemsJson),
  };
  assert.equal(anonymizedQuote.customerId, null);
  assert.equal(anonymizedQuote.customerEmail, "");
  assert.equal(anonymizedQuote.customerPhone, "");
  assert.equal(anonymizedQuote.county, "");
  assert.equal(anonymizedQuote.town, "");
  assert.equal(anonymizedQuote.notes, "");
  assert.equal(anonymizedQuote.total, quote.total);
  assert.equal(anonymizedQuote.subtotalKes, quote.subtotalKes);
  assert.equal(anonymizedQuote.vatAmountKes, quote.vatAmountKes);
  assert.equal(anonymizedQuote.status, quote.status);
  assert.match(anonymizedQuote.itemsJson, /Service details removed/);

  const anonymizedUser = anonymizedUserFields(anonymousEmail);
  assert.equal(anonymizedUser.isActive, false);
  assert.equal(anonymizedUser.phone, null);
  assert.equal(anonymizedUser.email, anonymousEmail);
  assert.equal(anonymizedUser.emailVerified, false);
});

test("audit metadata is retained with personal fields redacted and financial snapshots intact", () => {
  const metadata = {
    before: {
      customerName: "Jane Doe",
      customerEmail: "jane@example.com",
      customerPhone: "254712345678",
      propertyAddress: "1 Example Road",
      latitude: "-1.2864",
      notes: "Call Jane at the gate",
      totalKes: "116000.00",
      taxAmountKes: "16000.00",
    },
    after: {
      itemsJson: JSON.stringify([
        {
          type: "PRODUCT",
          productId: "product-1",
          sku: "INV-1",
          description: "Hybrid inverter",
          quantity: 1,
          unitPrice: "85000.00",
          taxCategory: "STANDARD_16",
          taxAmount: "11724.14",
        },
        {
          type: "SERVICE",
          description: "Install at Jane Doe's property",
          quantity: 1,
          unitPrice: "8500.00",
          taxCategory: "STANDARD_16",
          taxAmount: "1172.41",
        },
      ]),
    },
  };

  const anonymized = anonymizeCustomerAuditMetadata(metadata);
  assert.deepEqual(anonymized, {
    before: {
      customerName: "[redacted at customer request]",
      customerEmail: "[redacted at customer request]",
      customerPhone: "[redacted at customer request]",
      propertyAddress: "[redacted at customer request]",
      latitude: "[redacted at customer request]",
      notes: "[redacted at customer request]",
      totalKes: "116000.00",
      taxAmountKes: "16000.00",
    },
    after: {
      itemsJson: JSON.stringify([
        {
          type: "PRODUCT",
          productId: "product-1",
          sku: "INV-1",
          description: "Hybrid inverter",
          quantity: 1,
          unitPrice: "85000.00",
          taxCategory: "STANDARD_16",
          taxAmount: "11724.14",
        },
        {
          type: "SERVICE",
          description: "Service details removed",
          quantity: 1,
          unitPrice: "8500.00",
          taxCategory: "STANDARD_16",
          taxAmount: "1172.41",
        },
      ]),
    },
  });
});
