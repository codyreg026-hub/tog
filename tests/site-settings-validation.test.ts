import assert from "node:assert/strict";
import test from "node:test";
import {
  formatSiteSettingsError,
  parseServiceCounties,
  parseSocialLinksJson,
  siteSettingsFormSchema,
} from "../lib/site-settings-validation";

const validSettings = {
  companyName: "Olivian Group",
  tagline: "Solar systems for Kenyan homes and businesses.",
  logoSubtext: "Solar & installation",
  logoUrl: "",
  brandColorHex: "#38b6ff",
  announcementEnabled: true,
  announcementText: "",
  announcementCtaLabel: "",
  announcementCtaHref: "",
  salesPhone: "",
  supportPhone: "",
  whatsappNumber: "",
  supportEmail: "",
  headOfficeAddress: "Nairobi, Kenya",
  operatingHours: "Monday to Saturday",
  mpesaPaybillOrTill: "",
  mpesaPaymentInstructions: "",
  cashPaymentInstructions: "",
  epraLicenseNumber: "",
  companyKraPin: "",
  vatEnabled: false,
  pricesIncludeVat: true,
  standardVatRateBps: "1600",
  warrantyHighlightText: "",
  serviceCounties: "Nairobi\n Kiambu \nNairobi",
  socialLinksJson: "",
};

test("logo URL accepts empty, local upload, and HTTPS values", () => {
  for (const logoUrl of [
    "",
    "/uploads/brand/logo.webp",
    "https://cdn.example.com/logo.webp",
  ]) {
    const result = siteSettingsFormSchema.safeParse({
      ...validSettings,
      logoUrl,
    });
    assert.equal(result.success, true);
  }

  const invalid = siteSettingsFormSchema.safeParse({
    ...validSettings,
    logoUrl: "javascript:alert(1)",
  });
  assert.equal(invalid.success, false);
  if (!invalid.success) {
    assert.match(formatSiteSettingsError(invalid.error), /^Invalid logo URL:/);
  }

  const invalidCta = siteSettingsFormSchema.safeParse({
    ...validSettings,
    announcementCtaHref: "//example.com",
  });
  assert.equal(invalidCta.success, false);
});

test("optional settings fields accept blank values and empty social links", () => {
  const result = siteSettingsFormSchema.safeParse(validSettings);
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.logoUrl, null);
    assert.equal(result.data.announcementCtaHref, "");
    assert.equal(result.data.epraLicenseNumber, "");
    assert.equal(result.data.companyKraPin, null);
    assert.equal(result.data.warrantyHighlightText, "");
    assert.equal(result.data.socialLinksJson, "[]");
  }
});

test("VAT can only be enabled with a company KRA PIN and a positive configured rate", () => {
  const missingPin = siteSettingsFormSchema.safeParse({
    ...validSettings,
    vatEnabled: true,
  });
  assert.equal(missingPin.success, false);

  const missingRate = siteSettingsFormSchema.safeParse({
    ...validSettings,
    companyKraPin: "P123456789A",
    vatEnabled: true,
    standardVatRateBps: "0",
  });
  assert.equal(missingRate.success, false);

  const configured = siteSettingsFormSchema.safeParse({
    ...validSettings,
    companyKraPin: "P123456789A",
    vatEnabled: true,
    pricesIncludeVat: false,
  });
  assert.equal(configured.success, true);
});

test("service counties normalize multiline input and reject empty coverage", () => {
  assert.deepEqual(parseServiceCounties("Nairobi\n Kiambu \nNairobi"), {
    success: true,
    data: ["Nairobi", "Kiambu"],
  });
  assert.equal(parseServiceCounties("\n  \n").success, false);
});

test("social links accept an empty array or valid HTTPS/mailto links", () => {
  assert.deepEqual(parseSocialLinksJson("[]"), { success: true, data: [] });
  assert.deepEqual(
    parseSocialLinksJson(
      JSON.stringify([
        { label: "Website", href: "https://example.com" },
        { label: "Email", href: "mailto:hello@example.com" },
      ]),
    ),
    {
      success: true,
      data: [
        { label: "Website", href: "https://example.com" },
        { label: "Email", href: "mailto:hello@example.com" },
      ],
    },
  );
  const unsafe = parseSocialLinksJson(
    JSON.stringify([{ label: "Unsafe", href: "https://"}]),
  );
  assert.equal(unsafe.success, false);
  const invalid = parseSocialLinksJson("{");
  assert.equal(invalid.success, false);
  if (!invalid.success) {
    assert.match(invalid.error, /valid JSON array/);
  }
});
