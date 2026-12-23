import { epraLicenseDetails } from "@/lib/commercial-identity";
import type { SiteSettingsData } from "@/lib/site-settings";

export type EmailTemplateSettings = Pick<
  SiteSettingsData,
  | "companyName"
  | "brandColorHex"
  | "epraLicenseNumber"
  | "companyKraPin"
  | "headOfficeAddress"
  | "supportPhone"
  | "supportEmail"
>;

export type EmailTemplateDetail = {
  label: string;
  value: string;
};

export type EmailTemplateContent = {
  greeting?: string;
  summary: string;
  details?: readonly EmailTemplateDetail[];
  paragraphs?: readonly string[];
  cta?: {
    label: string;
    url: string;
  };
};

export type RenderedEmailTemplate = {
  html: string;
  text: string;
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeAccentColor(value: string): string {
  return /^#[0-9a-f]{6}$/i.test(value) ? value : "#15803d";
}

function safeHref(value: string): string | null {
  if (value.startsWith("/") && !value.startsWith("//")) {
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

function footerLines(settings: EmailTemplateSettings): string[] {
  const license = epraLicenseDetails(settings.epraLicenseNumber);
  return [
    settings.companyName,
    license ? `EPRA: ${license}` : "",
    settings.companyKraPin ? `Company KRA PIN: ${settings.companyKraPin}` : "",
    settings.headOfficeAddress ? `Address: ${settings.headOfficeAddress}` : "",
    settings.supportPhone ? `Support phone: ${settings.supportPhone}` : "",
    settings.supportEmail ? `Support email: ${settings.supportEmail}` : "",
  ].filter(Boolean);
}

function renderDetailsHtml(
  details: readonly EmailTemplateDetail[] | undefined,
): string {
  if (!details?.length) {
    return "";
  }
  const rows = details
    .map(
      ({ label, value }) =>
        `<tr><td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#475569;font-size:14px;vertical-align:top;">${escapeHtml(label)}</td><td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;font-weight:600;vertical-align:top;text-align:right;">${escapeHtml(value)}</td></tr>`,
    )
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #e2e8f0;border-radius:8px;border-collapse:separate;border-spacing:0;margin:20px 0;overflow:hidden;"><tbody>${rows}</tbody></table>`;
}

export function renderBrandedEmail(
  settings: EmailTemplateSettings,
  content: EmailTemplateContent,
): RenderedEmailTemplate {
  const accent = safeAccentColor(settings.brandColorHex);
  const greetingHtml = content.greeting
    ? `<p style="margin:0 0 12px;color:#0f172a;font-size:16px;line-height:24px;">${escapeHtml(content.greeting)}</p>`
    : "";
  const paragraphsHtml = (content.paragraphs ?? [])
    .map(
      (paragraph) =>
        `<p style="margin:14px 0 0;color:#334155;font-size:15px;line-height:24px;">${escapeHtml(paragraph).replaceAll("\n", "<br>")}</p>`,
    )
    .join("");
  const href = content.cta ? safeHref(content.cta.url) : null;
  const ctaHtml =
    content.cta && href
      ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 4px;"><tbody><tr><td bgcolor="${accent}" style="border-radius:6px;"><a href="${escapeHtml(href)}" style="display:inline-block;padding:12px 20px;color:#ffffff;font-size:14px;font-weight:700;line-height:20px;text-decoration:none;">${escapeHtml(content.cta.label)}</a></td></tr></tbody></table>`
      : "";
  const footerHtml = footerLines(settings)
    .map(
      (line) =>
        `<p style="margin:3px 0;color:#475569;font-size:12px;line-height:18px;">${escapeHtml(line)}</p>`,
    )
    .join("");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head><body style="margin:0;padding:0;background-color:#f1f5f9;font-family:Arial,Helvetica,sans-serif;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f1f5f9;"><tbody><tr><td align="center" style="padding:28px 12px;"><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;"><tbody><tr><td height="5" bgcolor="${accent}" style="height:5px;font-size:0;line-height:0;">&nbsp;</td></tr><tr><td style="padding:24px 28px 18px;"><p style="margin:0;color:#0f172a;font-size:20px;font-weight:700;line-height:28px;">${escapeHtml(settings.companyName)}</p></td></tr><tr><td style="padding:0 28px 26px;">${greetingHtml}<p style="margin:0;color:#334155;font-size:15px;line-height:24px;">${escapeHtml(content.summary)}</p>${renderDetailsHtml(content.details)}${paragraphsHtml}${ctaHtml}</td></tr><tr><td style="padding:18px 28px 22px;border-top:1px solid #e2e8f0;background-color:#f8fafc;"><p style="margin:0 0 9px;color:#334155;font-size:12px;font-weight:700;line-height:18px;">${escapeHtml(settings.companyName)} · Customer support</p>${footerHtml}<p style="margin:12px 0 0;color:#64748b;font-size:11px;line-height:17px;">You received this transactional email because of an order, quote, survey, payment, account request, or service update associated with you. This is not a marketing email.</p></td></tr></tbody></table></td></tr></tbody></table></body></html>`;

  const textParts = [
    settings.companyName,
    "",
    ...(content.greeting ? [content.greeting, ""] : []),
    content.summary,
    ...(content.details?.length
      ? [
          "",
          ...content.details.map(({ label, value }) => `${label}: ${value}`),
        ]
      : []),
    ...(content.paragraphs?.length ? ["", ...content.paragraphs] : []),
    ...(content.cta && href
      ? ["", `${content.cta.label}: ${href}`]
      : []),
    "",
    ...footerLines(settings),
    "",
    "You received this transactional email because of an order, quote, survey, payment, account request, or service update associated with you. This is not a marketing email.",
  ];

  return { html, text: textParts.join("\n") };
}
