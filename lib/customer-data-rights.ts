import { Prisma } from "@prisma/client";
import { parseStoredQuoteItems } from "@/lib/quote-items";
import { ANONYMIZED_CUSTOMER_NAME } from "@/lib/customer-privacy";

const sensitiveAuditKeys = new Set([
  "name",
  "email",
  "phone",
  "image",
  "customername",
  "customeremail",
  "customerphone",
  "deliveryaddress",
  "deliverycounty",
  "propertyaddress",
  "county",
  "town",
  "townorestate",
  "latitude",
  "longitude",
  "gpsaccuracymeters",
  "notes",
  "techniciannotes",
  "customercompletionsummary",
  "warrantynotes",
  "handovernotes",
  "inspectionphotourls",
  "servicedescription",
  "reason",
  "reasonnote",
  "rejectionreason",
]);

function anonymizeJsonValue(
  value: Prisma.JsonValue,
  key?: string,
): Prisma.InputJsonValue | null {
  if (key && sensitiveAuditKeys.has(key.toLowerCase())) {
    return "[redacted at customer request]";
  }
  if (key === "itemsJson" && typeof value === "string") {
    return anonymizeStoredQuoteItems(value);
  }
  if (value === null) {
    return null;
  }
  if (Array.isArray(value)) {
    return value.map((entry) => anonymizeJsonValue(entry));
  }
  if (typeof value === "object") {
    const entries: Array<[string, Prisma.InputJsonValue | null]> = [];
    for (const [childKey, childValue] of Object.entries(value)) {
      if (childValue !== undefined) {
        entries.push([
          childKey,
          anonymizeJsonValue(childValue, childKey),
        ]);
      }
    }
    return Object.fromEntries(entries);
  }
  return value;
}

export function anonymizeCustomerAuditMetadata(
  value: Exclude<Prisma.JsonValue, null>,
): Prisma.InputJsonValue {
  const anonymized = anonymizeJsonValue(value);
  if (anonymized === null) {
    throw new Error("Audit metadata unexpectedly resolved to JSON null.");
  }
  return anonymized;
}

export function anonymizeStoredQuoteItems(itemsJson: string): string {
  const items = parseStoredQuoteItems(itemsJson);
  return JSON.stringify(
    items.map((item) =>
      item.type === "SERVICE"
        ? { ...item, description: "Service details removed" }
        : item,
    ),
  );
}

export function anonymizedCustomerFields(email: string) {
  return {
    customerName: ANONYMIZED_CUSTOMER_NAME,
    customerEmail: email,
    customerPhone: "",
  };
}

export function anonymizedOrderFields(email: string) {
  return {
    ...anonymizedCustomerFields(email),
    customerId: null,
    deliveryAddress: "",
    deliveryCounty: "",
  };
}

export function anonymizedSurveyFields(email: string) {
  return {
    ...anonymizedCustomerFields(email),
    customerId: null,
    county: "",
    townOrEstate: "",
    propertyAddress: "",
    monthlyBillKes: null,
    recommendedInverterKva: null,
    recommendedBatteryKwh: null,
    recommendedSolarKw: null,
    preferredKitSlug: null,
    notes: null,
    technicianNotes: null,
    customerCompletionSummary: null,
    inspectionPhotoUrls: null,
    latitude: null,
    longitude: null,
    coordinateSource: "UNVERIFIED" as const,
    gpsAccuracyMeters: null,
    locationConsentAt: null,
  };
}

export function anonymizedQuoteFields(itemsJson: string) {
  return {
    customerId: null,
    customerName: ANONYMIZED_CUSTOMER_NAME,
    customerEmail: "",
    customerPhone: "",
    county: "",
    town: "",
    notes: "",
    itemsJson: anonymizeStoredQuoteItems(itemsJson),
  };
}

export function anonymizedUserFields(email: string) {
  return {
    name: ANONYMIZED_CUSTOMER_NAME,
    email,
    phone: null,
    image: null,
    emailVerified: false,
    isActive: false,
  };
}
