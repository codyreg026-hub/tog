import "server-only";

import { prisma } from "@/lib/prisma";
import { isValidSocialHref } from "@/lib/site-settings-validation";
import type { VatPricingMode } from "@/lib/tax";

export type SocialLink = {
  label: string;
  href: string;
};

export type SiteSettingsData = {
  companyName: string;
  tagline: string;
  logoSubtext: string;
  logoUrl: string | null;
  brandColorHex: string;
  announcementEnabled: boolean;
  announcementText: string;
  announcementCtaLabel: string;
  announcementCtaHref: string;
  salesPhone: string;
  supportPhone: string;
  whatsappNumber: string;
  supportEmail: string;
  headOfficeAddress: string;
  operatingHours: string;
  mpesaPaybillOrTill: string;
  mpesaPaymentInstructions: string;
  cashPaymentInstructions: string;
  epraLicenseNumber: string;
  companyKraPin: string | null;
  vatEnabled: boolean;
  vatPricingMode: VatPricingMode;
  pricesIncludeVat: boolean;
  standardVatRateBps: number;
  warrantyHighlightText: string;
  serviceCounties: string[];
  socialLinks: SocialLink[];
};

export const DEFAULT_SITE_SETTINGS: SiteSettingsData = {
  companyName: "Olivian Group",
  tagline: "Powering homes and businesses across Kenya.",
  logoSubtext: "Solar, storage & installation",
  logoUrl: null,
  brandColorHex: "#38b6ff",
  announcementEnabled: true,
  announcementText:
    "Planning a more reliable energy supply for your home or business?",
  announcementCtaLabel: "Explore solutions",
  announcementCtaHref: "/services",
  salesPhone: "",
  supportPhone: "",
  whatsappNumber: "",
  supportEmail: "info@olivian.co.ke",
  headOfficeAddress: "",
  operatingHours: "Monday–Saturday, 8:00am–5:00pm EAT.",
  mpesaPaybillOrTill: "",
  mpesaPaymentInstructions: "",
  cashPaymentInstructions: "",
  epraLicenseNumber: "",
  companyKraPin: null,
  vatEnabled: false,
  vatPricingMode: "UNCONFIGURED",
  pricesIncludeVat: true,
  standardVatRateBps: 1600,
  warrantyHighlightText:
    "Manufacturer warranty terms vary by product; confirm coverage in your quotation.",
  serviceCounties: [
    "Nairobi",
    "Kiambu",
    "Murang'a",
    "Kirinyaga",
    "Nyeri",
    "Nakuru",
  ],
  socialLinks: [],
};

function parseServiceCounties(value: string): string[] {
  const parsed: unknown = JSON.parse(value);
  if (!Array.isArray(parsed)) {
    throw new Error("Site settings service counties must be a JSON string array.");
  }
  const counties = parsed.filter(
    (county: unknown): county is string => typeof county === "string",
  );
  if (counties.length !== parsed.length) {
    throw new Error("Site settings service counties must be a JSON string array.");
  }
  return counties;
}

function isSocialLink(link: unknown): link is SocialLink {
  return (
    typeof link === "object" &&
    link !== null &&
    "label" in link &&
    typeof link.label === "string" &&
    "href" in link &&
    typeof link.href === "string" &&
    isValidSocialHref(link.href)
  );
}

function parseSocialLinks(value: string): SocialLink[] {
  const parsed: unknown = JSON.parse(value);
  if (!Array.isArray(parsed)) {
    throw new Error("Site settings social links must contain safe HTTPS or mailto URLs.");
  }
  const links = parsed.filter(isSocialLink);
  if (links.length !== parsed.length) {
    throw new Error("Site settings social links must contain safe HTTPS or mailto URLs.");
  }
  return links;
}

function getLogoUrl(value: string | null): string | null {
  if (!value) {
    return null;
  }
  if (
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.includes("\\") &&
    !/[\u0000-\u001f]/.test(value)
  ) {
    return value;
  }
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

export async function getSiteSettings(): Promise<SiteSettingsData> {
  const settings = await prisma.siteSettings.findUnique({
    where: { id: "default" },
  });

  if (!settings) {
    return DEFAULT_SITE_SETTINGS;
  }

  return {
    companyName: settings.companyName,
    tagline: settings.tagline,
    logoSubtext: settings.logoSubtext,
    logoUrl: getLogoUrl(settings.logoUrl),
    brandColorHex: /^#[0-9A-Fa-f]{6}$/.test(settings.brandColorHex)
      ? settings.brandColorHex
      : "#38b6ff",
    announcementEnabled: settings.announcementEnabled,
    announcementText: settings.announcementText,
    announcementCtaLabel: settings.announcementCtaLabel,
    announcementCtaHref: settings.announcementCtaHref,
    salesPhone: settings.salesPhone,
    supportPhone: settings.supportPhone,
    whatsappNumber: settings.whatsappNumber,
    supportEmail: settings.supportEmail,
    headOfficeAddress: settings.headOfficeAddress,
    operatingHours: settings.operatingHours,
    mpesaPaybillOrTill:
      settings.mpesaPaybillOrTill.trim() ===
      "Payment details provided on your official invoice."
        ? ""
        : settings.mpesaPaybillOrTill,
    mpesaPaymentInstructions: settings.mpesaPaymentInstructions ?? "",
    cashPaymentInstructions: settings.cashPaymentInstructions ?? "",
    epraLicenseNumber: settings.epraLicenseNumber,
    companyKraPin: settings.companyKraPin || null,
    vatEnabled: settings.vatEnabled,
    vatPricingMode: settings.vatPricingMode,
    pricesIncludeVat: settings.pricesIncludeVat,
    standardVatRateBps: settings.standardVatRateBps,
    warrantyHighlightText: settings.warrantyHighlightText,
    serviceCounties: parseServiceCounties(settings.serviceCountiesJson),
    socialLinks: parseSocialLinks(settings.socialLinksJson),
  };
}

export async function getSiteSettingsOrDefault(
  loadSettings: () => Promise<SiteSettingsData> = getSiteSettings,
): Promise<SiteSettingsData> {
  try {
    return await loadSettings();
  } catch (caughtError: unknown) {
    console.error("Site settings could not be loaded; using default settings.", {
      errorName:
        caughtError instanceof Error ? caughtError.name : "UnknownError",
    });
    return DEFAULT_SITE_SETTINGS;
  }
}
