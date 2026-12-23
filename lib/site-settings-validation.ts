import { z } from "zod";

export type SiteSettingsSocialLink = {
  label: string;
  href: string;
};

function isSafeLogoUrl(value: string): boolean {
  if (!value) {
    return true;
  }
  if (/^\/uploads\/[a-zA-Z0-9._/-]+$/.test(value)) {
    return !value.split("/").includes("..");
  }
  try {
    const url = new URL(value);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.hostname.length > 0
    );
  } catch {
    return false;
  }
}

export function isValidSocialHref(value: string): boolean {
  if (/^mailto:/i.test(value)) {
    return z.email().safeParse(value.slice("mailto:".length).split("?")[0]).success;
  }
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.length > 0;
  } catch {
    return false;
  }
}

const contactPhoneSchema = z
  .string()
  .trim()
  .max(32)
  .refine(
    (phone) => phone === "" || /^[+0-9 ()-]+$/.test(phone),
    "Use only digits, spaces, +, parentheses, or hyphens for phone numbers.",
  );

export const socialLinksSchema = z
  .array(
    z.object({
      label: z.string().trim().min(1).max(64),
      href: z
        .string()
        .trim()
        .max(2048)
        .refine(isValidSocialHref, "Use a valid HTTPS or mailto URL."),
    }),
  )
  .max(30);

export const siteSettingsFormSchema = z.object({
  companyName: z.string().trim().min(2).max(191),
  tagline: z.string().trim().min(2).max(191),
  logoSubtext: z.string().trim().min(2).max(191),
  logoUrl: z
    .string()
    .trim()
    .max(2048)
    .refine(
      isSafeLogoUrl,
      "Use an /uploads path or a valid HTTP(S) URL.",
    )
    .transform((url) => url || null),
  brandColorHex: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Enter a valid six-digit hex color."),
  announcementEnabled: z.boolean(),
  announcementText: z.string().trim().max(5000),
  announcementCtaLabel: z.string().trim().max(191),
  announcementCtaHref: z
    .string()
    .trim()
    .max(191)
    .refine(
      (href) =>
        href === "" ||
        (href.startsWith("/") &&
          !href.startsWith("//") &&
          !href.includes("\\")),
      "Enter a local site path beginning with /.",
    ),
  salesPhone: contactPhoneSchema,
  supportPhone: contactPhoneSchema,
  whatsappNumber: contactPhoneSchema,
  supportEmail: z
    .string()
    .trim()
    .max(191)
    .refine(
      (email) => email === "" || z.email().safeParse(email).success,
      "Enter a valid support email.",
    ),
  headOfficeAddress: z.string().trim().max(5000),
  operatingHours: z.string().trim().min(2).max(5000),
  mpesaPaybillOrTill: z.string().trim().max(191),
  mpesaPaymentInstructions: z.string().trim().max(5000),
  cashPaymentInstructions: z.string().trim().max(5000),
  epraLicenseNumber: z.string().trim().max(191),
  companyKraPin: z
    .string()
    .trim()
    .max(32)
    .transform((value) => value || null),
  vatEnabled: z.boolean(),
  pricesIncludeVat: z.boolean(),
  standardVatRateBps: z
    .string()
    .trim()
    .regex(/^\d{1,5}$/, "Enter the VAT rate in basis points.")
    .transform(Number)
    .pipe(z.number().int().min(0).max(10_000)),
  warrantyHighlightText: z.string().trim().max(5000),
  serviceCounties: z.string().max(10_000),
  socialLinksJson: z
    .string()
    .max(10_000)
    .transform((value) => value.trim() || "[]"),
}).superRefine((settings, context) => {
  if (settings.vatEnabled && !settings.companyKraPin) {
    context.addIssue({
      code: "custom",
      message: "Enter the company KRA PIN before enabling VAT.",
      path: ["companyKraPin"],
    });
  }
  if (
    settings.vatEnabled &&
    settings.standardVatRateBps === 0
  ) {
    context.addIssue({
      code: "custom",
      message: "Enter a positive standard VAT rate when VAT is enabled.",
      path: ["standardVatRateBps"],
    });
  }
});

const fieldLabels: Record<string, string> = {
  announcementCtaHref: "announcement CTA path",
  announcementCtaLabel: "announcement CTA label",
  brandColorHex: "brand color",
  cashPaymentInstructions: "cash payment instructions",
  companyKraPin: "company KRA PIN",
  companyName: "company name",
  epraLicenseNumber: "EPRA license number",
  headOfficeAddress: "physical address",
  logoSubtext: "logo subtext",
  logoUrl: "logo URL",
  mpesaPaybillOrTill: "M-Pesa Paybill / Till",
  mpesaPaymentInstructions: "M-Pesa payment instructions",
  operatingHours: "operating hours",
  salesPhone: "sales phone",
  serviceCounties: "service counties",
  socialLinksJson: "social links",
  supportEmail: "support email",
  supportPhone: "support phone",
  tagline: "tagline",
  warrantyHighlightText: "warranty highlight",
  standardVatRateBps: "standard VAT rate",
  whatsappNumber: "WhatsApp number",
};

export function formatSiteSettingsError(
  error: z.ZodError,
  fallbackField = "site settings",
): string {
  const issue = error.issues[0];
  if (!issue) {
    return `Invalid ${fallbackField}.`;
  }
  const path = issue.path[0];
  const field =
    typeof path === "string"
      ? fieldLabels[path] ?? path
      : fallbackField;
  return `Invalid ${field}: ${issue.message}`;
}

export type ValidationResult<T> =
  | { success: true; data: T }
  | { success: false; error: string };

export function parseServiceCounties(
  value: string,
): ValidationResult<string[]> {
  const counties = [
    ...new Set(
      value
        .split(/\r?\n/)
        .map((county) => county.trim())
        .filter(Boolean),
    ),
  ];
  if (counties.length === 0 || counties.length > 50) {
    return {
      success: false,
      error: "Enter between 1 and 50 service counties or areas, one per line.",
    };
  }
  if (counties.some((county) => county.length > 191)) {
    return {
      success: false,
      error: "Each service county or area must be 191 characters or fewer.",
    };
  }
  return { success: true, data: counties };
}

export function parseSocialLinksJson(
  value: string,
): ValidationResult<SiteSettingsSocialLink[]> {
  let rawLinks: unknown;
  try {
    rawLinks = JSON.parse(value.trim() || "[]");
  } catch {
    return { success: false, error: "Enter a valid JSON array." };
  }
  const result = socialLinksSchema.safeParse(rawLinks);
  if (!result.success) {
    return {
      success: false,
      error: formatSiteSettingsError(result.error, "social links").replace(
        /^Invalid social links:\s*/,
        "",
      ),
    };
  }
  return { success: true, data: result.data };
}
