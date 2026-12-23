"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { AdminActionState } from "@/app/admin/actions";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireAdminCapability, RoleAuthorizationError } from "@/lib/rbac";
import {
  canUpdateCommercialIdentity,
  canUpdateTaxConfiguration,
} from "@/lib/site-settings-permissions";
import type { SiteSettingsData, SocialLink } from "@/lib/site-settings";
import {
  formatSiteSettingsError,
  parseServiceCounties,
  parseSocialLinksJson,
  siteSettingsFormSchema,
} from "@/lib/site-settings-validation";

function value(formData: FormData, key: string): string {
  const field = formData.get(key);
  return typeof field === "string" ? field : "";
}

function actionError(error: unknown): AdminActionState {
  if (error instanceof RoleAuthorizationError) {
    return { error: error.message, success: null };
  }
  if (error instanceof z.ZodError) {
    return {
      error: formatSiteSettingsError(error),
      success: null,
    };
  }
  console.error("Site settings action failed.", {
    errorName: error instanceof Error ? error.name : "UnknownError",
    errorCode:
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      typeof error.code === "string"
        ? error.code
        : undefined,
  });
  return {
    error: "Site settings could not be saved. Please review the form and try again.",
    success: null,
  };
}

function settingsAuditSnapshot(settings: SiteSettingsData) {
  return {
    companyName: settings.companyName,
    tagline: settings.tagline,
    logoSubtext: settings.logoSubtext,
    logoUrl: settings.logoUrl,
    brandColorHex: settings.brandColorHex,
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
    mpesaPaybillOrTill: settings.mpesaPaybillOrTill,
    mpesaPaymentInstructions: settings.mpesaPaymentInstructions,
    cashPaymentInstructions: settings.cashPaymentInstructions,
    epraLicenseNumber: settings.epraLicenseNumber,
    companyKraPin: settings.companyKraPin,
    vatEnabled: settings.vatEnabled,
    vatPricingMode: settings.vatPricingMode,
    pricesIncludeVat: settings.pricesIncludeVat,
    standardVatRateBps: settings.standardVatRateBps,
    warrantyHighlightText: settings.warrantyHighlightText,
    serviceCounties: settings.serviceCounties,
    socialLinks: settings.socialLinks,
  };
}

export async function updateSiteSettingsAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("settings");
  const parsed = siteSettingsFormSchema.safeParse({
      companyName: value(formData, "companyName"),
      tagline: value(formData, "tagline"),
      logoSubtext: value(formData, "logoSubtext"),
      logoUrl: value(formData, "logoUrl"),
      brandColorHex: value(formData, "brandColorHex"),
      announcementEnabled: formData.get("announcementEnabled") === "true",
      announcementText: value(formData, "announcementText"),
      announcementCtaLabel: value(formData, "announcementCtaLabel"),
      announcementCtaHref: value(formData, "announcementCtaHref"),
      salesPhone: value(formData, "salesPhone"),
      supportPhone: value(formData, "supportPhone"),
      whatsappNumber: value(formData, "whatsappNumber"),
      supportEmail: value(formData, "supportEmail"),
      headOfficeAddress: value(formData, "headOfficeAddress"),
      operatingHours: value(formData, "operatingHours"),
      mpesaPaybillOrTill: value(formData, "mpesaPaybillOrTill"),
      mpesaPaymentInstructions: value(formData, "mpesaPaymentInstructions"),
      cashPaymentInstructions: value(formData, "cashPaymentInstructions"),
      epraLicenseNumber: value(formData, "epraLicenseNumber"),
      companyKraPin: value(formData, "companyKraPin"),
      vatEnabled: formData.get("vatEnabled") === "true",
      pricesIncludeVat: formData.get("pricesIncludeVat") === "true",
      standardVatRateBps: value(formData, "standardVatRateBps"),
      warrantyHighlightText: value(formData, "warrantyHighlightText"),
      serviceCounties: value(formData, "serviceCounties"),
      socialLinksJson: value(formData, "socialLinksJson"),
    });
  if (!parsed.success) {
    return {
      error: formatSiteSettingsError(parsed.error),
      success: null,
    };
  }

  const serviceCountiesResult = parseServiceCounties(parsed.data.serviceCounties);
  if (!serviceCountiesResult.success) {
    return {
      error: `Invalid service counties: ${serviceCountiesResult.error}`,
      success: null,
    };
  }
  const socialLinksResult = parseSocialLinksJson(parsed.data.socialLinksJson);
  if (!socialLinksResult.success) {
    return {
      error: `Invalid social links: ${socialLinksResult.error}`,
      success: null,
    };
  }
  const socialLinks: SocialLink[] = socialLinksResult.data;
  const settings: SiteSettingsData = {
    companyName: parsed.data.companyName,
    tagline: parsed.data.tagline,
    logoSubtext: parsed.data.logoSubtext,
    logoUrl: parsed.data.logoUrl,
    brandColorHex: parsed.data.brandColorHex,
    announcementEnabled: parsed.data.announcementEnabled,
    announcementText: parsed.data.announcementText,
    announcementCtaLabel: parsed.data.announcementCtaLabel,
    announcementCtaHref: parsed.data.announcementCtaHref,
    salesPhone: parsed.data.salesPhone,
    supportPhone: parsed.data.supportPhone,
    whatsappNumber: parsed.data.whatsappNumber,
    supportEmail: parsed.data.supportEmail,
    headOfficeAddress: parsed.data.headOfficeAddress,
    operatingHours: parsed.data.operatingHours,
    mpesaPaybillOrTill: parsed.data.mpesaPaybillOrTill,
    mpesaPaymentInstructions: parsed.data.mpesaPaymentInstructions,
    cashPaymentInstructions: parsed.data.cashPaymentInstructions,
    epraLicenseNumber: parsed.data.epraLicenseNumber,
    companyKraPin: parsed.data.companyKraPin,
    vatEnabled: parsed.data.vatEnabled,
    vatPricingMode: parsed.data.vatEnabled
      ? parsed.data.pricesIncludeVat
        ? "TAX_INCLUSIVE"
        : "TAX_EXCLUSIVE"
      : "UNCONFIGURED",
    pricesIncludeVat: parsed.data.pricesIncludeVat,
    standardVatRateBps: parsed.data.standardVatRateBps,
    warrantyHighlightText: parsed.data.warrantyHighlightText,
    serviceCounties: serviceCountiesResult.data,
    socialLinks,
  };

  try {
    await prisma.$transaction(async (tx) => {
      const beforeRow = await tx.siteSettings.findUnique({ where: { id: "default" } });
      if (
        !canUpdateCommercialIdentity(
          actor.role,
          beforeRow
            ? {
                companyKraPin: beforeRow.companyKraPin,
                headOfficeAddress: beforeRow.headOfficeAddress,
                epraLicenseNumber: beforeRow.epraLicenseNumber,
                salesPhone: beforeRow.salesPhone,
                supportPhone: beforeRow.supportPhone,
                supportEmail: beforeRow.supportEmail,
                mpesaPaybillOrTill: beforeRow.mpesaPaybillOrTill,
              }
            : null,
          settings,
        )
      ) {
        throw new RoleAuthorizationError(
          "Only a Super Admin can change commercial identity and payment details.",
          403,
        );
      }
      if (
        !canUpdateTaxConfiguration(
          actor.role,
          beforeRow
            ? {
                vatEnabled: beforeRow.vatEnabled,
                pricesIncludeVat: beforeRow.pricesIncludeVat,
                standardVatRateBps: beforeRow.standardVatRateBps,
              }
            : null,
          settings,
        )
      ) {
        throw new RoleAuthorizationError(
          "Only a Super Admin can change VAT configuration.",
          403,
        );
      }
      const beforeAudit = beforeRow
        ? {
            companyName: beforeRow.companyName,
            tagline: beforeRow.tagline,
            logoSubtext: beforeRow.logoSubtext,
            logoUrl: beforeRow.logoUrl,
            brandColorHex: beforeRow.brandColorHex,
            announcementEnabled: beforeRow.announcementEnabled,
            announcementText: beforeRow.announcementText,
            announcementCtaLabel: beforeRow.announcementCtaLabel,
            announcementCtaHref: beforeRow.announcementCtaHref,
            salesPhone: beforeRow.salesPhone,
            supportPhone: beforeRow.supportPhone,
            whatsappNumber: beforeRow.whatsappNumber,
            supportEmail: beforeRow.supportEmail,
            headOfficeAddress: beforeRow.headOfficeAddress,
            operatingHours: beforeRow.operatingHours,
            mpesaPaybillOrTill: beforeRow.mpesaPaybillOrTill,
            mpesaPaymentInstructions: beforeRow.mpesaPaymentInstructions,
            cashPaymentInstructions: beforeRow.cashPaymentInstructions,
            epraLicenseNumber: beforeRow.epraLicenseNumber,
            companyKraPin: beforeRow.companyKraPin,
            vatEnabled: beforeRow.vatEnabled,
            vatPricingMode: beforeRow.vatPricingMode,
            pricesIncludeVat: beforeRow.pricesIncludeVat,
            standardVatRateBps: beforeRow.standardVatRateBps,
            warrantyHighlightText: beforeRow.warrantyHighlightText,
            serviceCountiesJson: beforeRow.serviceCountiesJson,
            socialLinksJson: beforeRow.socialLinksJson,
          }
        : null;
      const persisted = await tx.siteSettings.upsert({
        where: { id: "default" },
        update: {
          companyName: settings.companyName,
          tagline: settings.tagline,
          logoSubtext: settings.logoSubtext,
          logoUrl: settings.logoUrl,
          brandColorHex: settings.brandColorHex,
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
          mpesaPaybillOrTill: settings.mpesaPaybillOrTill,
          mpesaPaymentInstructions: settings.mpesaPaymentInstructions,
          cashPaymentInstructions: settings.cashPaymentInstructions,
          epraLicenseNumber: settings.epraLicenseNumber,
          companyKraPin: settings.companyKraPin,
          vatEnabled: settings.vatEnabled,
          vatPricingMode: settings.vatPricingMode,
          pricesIncludeVat: settings.pricesIncludeVat,
          standardVatRateBps: settings.standardVatRateBps,
          warrantyHighlightText: settings.warrantyHighlightText,
          serviceCountiesJson: JSON.stringify(settings.serviceCounties),
          socialLinksJson: JSON.stringify(settings.socialLinks),
        },
        create: {
          id: "default",
          companyName: settings.companyName,
          tagline: settings.tagline,
          logoSubtext: settings.logoSubtext,
          logoUrl: settings.logoUrl,
          brandColorHex: settings.brandColorHex,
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
          mpesaPaybillOrTill: settings.mpesaPaybillOrTill,
          mpesaPaymentInstructions: settings.mpesaPaymentInstructions,
          cashPaymentInstructions: settings.cashPaymentInstructions,
          epraLicenseNumber: settings.epraLicenseNumber,
          companyKraPin: settings.companyKraPin,
          vatEnabled: settings.vatEnabled,
          vatPricingMode: settings.vatPricingMode,
          pricesIncludeVat: settings.pricesIncludeVat,
          standardVatRateBps: settings.standardVatRateBps,
          warrantyHighlightText: settings.warrantyHighlightText,
          serviceCountiesJson: JSON.stringify(settings.serviceCounties),
          socialLinksJson: JSON.stringify(settings.socialLinks),
        },
        select: { id: true },
      });
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "site_settings.updated",
        targetEntity: "SiteSettings",
        targetId: persisted.id,
        metadata: {
          before: beforeAudit,
          after: settingsAuditSnapshot(settings),
        },
      });
    });
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidatePath("/", "layout");
  revalidatePath("/admin/settings");
  return { error: null, success: "Site settings saved and published." };
}
