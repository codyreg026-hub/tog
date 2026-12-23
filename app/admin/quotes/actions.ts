"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { Prisma, type UserRole } from "@prisma/client";
import { z } from "zod";
import type { AdminActionState } from "@/app/admin/actions";
import { writeAuditLog } from "@/lib/audit";
import { canConvertAcceptedQuote } from "@/lib/order-workflows";
import { kenyaCountySchema } from "@/lib/kenya-counties";
import {
  initiateMpesaStkPush,
  kenyanPhoneSchema,
  type StkPushResult,
} from "@/lib/mpesa";
import {
  notifyQuoteAccepted,
  notifyOrderCreated,
  sendCustomerQuoteEmail,
  type EmailDeliveryResult,
} from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { createQuoteDocumentUrl } from "@/lib/quote-document-access";
import {
  calculateSuggestedInstallationFeeCents,
  getRequiredQuoteProductQuantities,
  hasSufficientQuoteStock,
  parseQuoteLineInputs,
  parseStoredQuoteItems,
  type StoredQuoteLine,
} from "@/lib/quote-items";
import {
  calculateTaxBreakdown,
  centsToDecimalKes,
  decimalKesToCents,
  summarizeTaxSnapshots,
  TAX_CATEGORIES,
  type TaxLineInput,
  type TaxSnapshotLine,
} from "@/lib/tax";
import { requireAdminCapability, RoleAuthorizationError } from "@/lib/rbac";
import {
  canOverrideQuotePricing,
  isValidMpesaQuoteAmount,
} from "@/lib/quote-policy";

class QuoteActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "QuoteActionError";
  }
}

function formString(formData: FormData, key: string): string {
  const field = formData.get(key);
  return typeof field === "string" ? field : "";
}

function quoteError(error: unknown): AdminActionState {
  if (
    error instanceof QuoteActionError ||
    error instanceof RoleAuthorizationError
  ) {
    return { error: error.message, success: null };
  }
  console.error("Custom quote action failed.", error);
  return {
    error: "The quote could not be saved. Refresh the page and try again.",
    success: null,
  };
}

const draftFormSchema = z.object({
  quoteId: z.string().trim().max(191),
  surveyId: z.string().trim().max(191),
  customerName: z.string().trim().max(191),
  customerEmail: z.string().trim().max(191),
  customerPhone: z.string().trim().max(32),
  county: kenyaCountySchema,
  town: z.string().trim().max(191),
  itemsJson: z.string().max(20_000),
  installationFee: z.string().trim().regex(/^\d{1,8}(?:\.\d{1,2})?$/),
  installationFeeTaxCategory: z
    .enum(TAX_CATEGORIES)
    .default("STANDARD_16"),
  validUntil: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((value) => {
      const parsed = new Date(`${value}T00:00:00.000Z`);
      return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
    }, "Choose a valid expiry date."),
  notes: z.string().trim().max(5000),
});

type DraftForm = z.infer<typeof draftFormSchema>;

type NormalizedDraft = {
  surveyId: string | null;
  customerId: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  county: string;
  town: string;
  itemsJson: string;
  subtotalKes: Prisma.Decimal;
  installationFee: Prisma.Decimal;
  installationFeeTaxCategory: "STANDARD_16" | "EXEMPT" | "ZERO_RATED";
  installationFeeTaxAmount: Prisma.Decimal;
  vatAmountKes: Prisma.Decimal;
  taxSummaryJson: string;
  vatEnabled: boolean;
  vatPricingMode: "UNCONFIGURED" | "TAX_EXCLUSIVE" | "TAX_INCLUSIVE";
  pricesIncludeVat: boolean;
  standardVatRateBps: number;
  total: Prisma.Decimal;
  validUntil: Date;
  notes: string;
};

const maxQuoteTotal = new Prisma.Decimal("99999999.99");

function decimalToCents(value: Prisma.Decimal): number {
  const [whole, fraction = "00"] = value.toFixed(2).split(".");
  return Number(whole) * 100 + Number(fraction);
}

async function prepareDraft(
  tx: Prisma.TransactionClient,
  actorRole: UserRole,
  form: DraftForm,
): Promise<NormalizedDraft> {
  const lines = parseQuoteLineInputs(form.itemsJson);
  if (
    !canOverrideQuotePricing(actorRole) &&
    lines.some((line) => line.type === "SERVICE")
  ) {
    throw new QuoteActionError(
      "Custom service pricing requires an Operations Manager.",
    );
  }
  if (
    !canOverrideQuotePricing(actorRole) &&
    form.installationFeeTaxCategory !== "STANDARD_16"
  ) {
    throw new QuoteActionError(
      "Only an Operations Manager can change the installation tax category.",
    );
  }
  if (
    !canOverrideQuotePricing(actorRole) &&
    lines.some(
      (line) =>
        line.type === "SERVICE" && line.taxCategory !== "STANDARD_16",
    )
  ) {
    throw new QuoteActionError(
      "Only an Operations Manager can change a service tax category.",
    );
  }

  const survey = form.surveyId
    ? await tx.siteSurveyBooking.findUnique({
        where: { id: form.surveyId },
        select: {
          id: true,
          status: true,
          customerId: true,
          customerName: true,
          customerEmail: true,
          customerPhone: true,
          county: true,
          townOrEstate: true,
        },
      })
    : null;
  if (
    form.surveyId &&
    (!survey || !["IN_PROGRESS", "COMPLETED"].includes(survey.status))
  ) {
    throw new QuoteActionError(
      "Quotes can only be linked to an in-progress or completed survey.",
    );
  }

  const customerName = survey?.customerName ?? form.customerName;
  const emailCandidate = survey?.customerEmail ?? form.customerEmail;
  const phoneCandidate = survey?.customerPhone ?? form.customerPhone;
  const county = survey?.county ?? form.county;
  const town = survey?.townOrEstate ?? form.town;
  const contact = z
    .object({
      customerName: z.string().trim().min(2).max(191),
      customerEmail: z
        .string()
        .trim()
        .email()
        .max(191)
        .transform((value) => value.toLowerCase()),
      customerPhone: kenyanPhoneSchema,
      county: kenyaCountySchema,
      town: z.string().trim().min(2).max(191),
    })
    .safeParse({
      customerName,
      customerEmail: emailCandidate,
      customerPhone: phoneCandidate,
      county,
      town,
    });
  if (!contact.success) {
    throw new QuoteActionError(
      contact.error.issues[0]?.message ?? "Enter valid customer details.",
    );
  }

  const productSkus = [
    ...new Set(
      lines
        .filter((line) => line.type === "PRODUCT")
        .map((line) => line.sku),
    ),
  ];
  const products = productSkus.length
    ? await tx.product.findMany({
        where: { sku: { in: productSkus }, deletedAt: null },
        select: {
          id: true,
          sku: true,
          name: true,
          price: true,
          taxCategory: true,
        },
      })
    : [];
  const productsBySku = new Map(products.map((product) => [product.sku, product]));
  if (productsBySku.size !== productSkus.length) {
    const missingSku = productSkus.find((sku) => !productsBySku.has(sku));
    throw new QuoteActionError(
      `Catalog item ${missingSku ?? ""} is unavailable. Refresh the quote and try again.`,
    );
  }

  let subtotal = new Prisma.Decimal(0);
  let productSubtotal = new Prisma.Decimal(0);
  const storedLines: StoredQuoteLine[] = lines.map((line) => {
    if (line.type === "SERVICE") {
      const unitPrice = new Prisma.Decimal(line.unitPrice);
      subtotal = subtotal.plus(unitPrice.mul(line.quantity));
      return {
        type: "SERVICE",
        description: line.description,
        quantity: line.quantity,
        unitPrice: unitPrice.toFixed(2),
        taxCategory: line.taxCategory,
      };
    }

    const product = productsBySku.get(line.sku);
    if (!product) {
      throw new QuoteActionError(`Catalog item ${line.sku} is unavailable.`);
    }
    const lineTotal = product.price.mul(line.quantity);
    subtotal = subtotal.plus(lineTotal);
    productSubtotal = productSubtotal.plus(lineTotal);
    return {
      type: "PRODUCT",
      productId: product.id,
      sku: product.sku,
      description: product.name,
      quantity: line.quantity,
      unitPrice: product.price.toFixed(2),
      taxCategory: product.taxCategory,
    };
  });

  const installationFee = new Prisma.Decimal(form.installationFee);
  const productSubtotalCents = decimalToCents(productSubtotal);
  const suggestedInstallationFeeCents =
    calculateSuggestedInstallationFeeCents(productSubtotalCents);
  const suggestedInstallationFee = new Prisma.Decimal(
    suggestedInstallationFeeCents,
  ).div(100);
  if (
    !canOverrideQuotePricing(actorRole) &&
    !installationFee.eq(suggestedInstallationFee)
  ) {
    throw new QuoteActionError(
      "The automatic installation fee must be 10% of the current catalog product subtotal. Refresh and try again.",
    );
  }
  const taxSettings = await tx.siteSettings.findUnique({
    where: { id: "default" },
    select: {
      vatEnabled: true,
      vatPricingMode: true,
      pricesIncludeVat: true,
      standardVatRateBps: true,
    },
  });
  const vatEnabled = taxSettings?.vatEnabled ?? false;
  const vatPricingMode = taxSettings?.vatPricingMode ?? "UNCONFIGURED";
  const pricesIncludeVat = taxSettings?.pricesIncludeVat ?? true;
  const standardVatRateBps = taxSettings?.standardVatRateBps ?? 1600;
  if (vatEnabled && vatPricingMode === "UNCONFIGURED") {
    throw new QuoteActionError(
      "VAT is enabled without a price treatment. Ask a Super Admin to configure Site Settings.",
    );
  }
  const installationFeeTaxCategory = form.installationFeeTaxCategory;
  const taxLines: TaxLineInput[] = [
    ...storedLines.map((line) => ({
      amountCents: decimalKesToCents(
        new Prisma.Decimal(line.unitPrice)
          .mul(line.quantity)
          .toFixed(2),
      ),
      taxCategory: line.taxCategory ?? "STANDARD_16",
    })),
    {
      amountCents: decimalKesToCents(installationFee.toFixed(2)),
      taxCategory: installationFeeTaxCategory,
    },
  ];
  const taxBreakdown = calculateTaxBreakdown(
    taxLines,
    vatEnabled,
    vatPricingMode,
    standardVatRateBps,
  );
  const taxedLines = storedLines.map((line, index) => ({
    ...line,
    taxCategory: line.taxCategory ?? "STANDARD_16",
    taxAmount: centsToDecimalKes(taxBreakdown.lineTaxCents[index]),
  }));
  const installationFeeTaxAmount = new Prisma.Decimal(
    centsToDecimalKes(
      taxBreakdown.lineTaxCents[storedLines.length],
    ),
  );
  const taxAmount = new Prisma.Decimal(
    centsToDecimalKes(taxBreakdown.taxAmountCents),
  );
  const total = new Prisma.Decimal(
    centsToDecimalKes(taxBreakdown.totalCents),
  );
  if (total.gt(maxQuoteTotal)) {
    throw new QuoteActionError("Quote total exceeds the supported KES limit.");
  }

  let customerId = survey?.customerId ?? null;
  if (customerId) {
    const surveyCustomer = await tx.user.findFirst({
      where: { id: customerId, role: "CUSTOMER", isActive: true },
      select: { id: true },
    });
    customerId = surveyCustomer?.id ?? null;
  } else {
    const matchingCustomer = await tx.user.findFirst({
      where: {
        email: contact.data.customerEmail,
        role: "CUSTOMER",
        isActive: true,
      },
      select: { id: true },
    });
    customerId = matchingCustomer?.id ?? null;
  }

  return {
    surveyId: survey?.id ?? null,
    customerId,
    customerName: contact.data.customerName,
    customerEmail: contact.data.customerEmail,
    customerPhone: contact.data.customerPhone,
    county: contact.data.county,
    town: contact.data.town,
    itemsJson: JSON.stringify(taxedLines),
    subtotalKes: subtotal,
    installationFee,
    installationFeeTaxCategory,
    installationFeeTaxAmount,
    vatAmountKes: taxAmount,
    taxSummaryJson: JSON.stringify(taxBreakdown),
    vatEnabled,
    vatPricingMode,
    pricesIncludeVat,
    standardVatRateBps,
    total,
    validUntil: new Date(`${form.validUntil}T23:59:59.999Z`),
    notes: form.notes,
  };
}

function quoteSnapshot(quote: {
  quoteNumber: string;
  status: string;
  itemsJson: string;
  subtotalKes: Prisma.Decimal;
  installationFee: Prisma.Decimal;
  installationFeeTaxCategory: "STANDARD_16" | "EXEMPT" | "ZERO_RATED";
  installationFeeTaxAmount: Prisma.Decimal;
  vatAmountKes: Prisma.Decimal;
  taxSummaryJson: string | null;
  vatEnabled: boolean;
  vatPricingMode: "UNCONFIGURED" | "TAX_EXCLUSIVE" | "TAX_INCLUSIVE";
  pricesIncludeVat: boolean;
  standardVatRateBps: number;
  total: Prisma.Decimal;
  validUntil: Date;
  convertedOrderId: string | null;
}) {
  return {
    quoteNumber: quote.quoteNumber,
    status: quote.status,
    itemsJson: quote.itemsJson,
    subtotalKes: quote.subtotalKes.toString(),
    installationFeeKes: quote.installationFee.toString(),
    installationFeeTaxCategory: quote.installationFeeTaxCategory,
    installationFeeTaxAmountKes: quote.installationFeeTaxAmount.toString(),
    taxAmountKes: quote.vatAmountKes.toString(),
    taxSummaryJson: quote.taxSummaryJson,
    vatEnabled: quote.vatEnabled,
    vatPricingMode: quote.vatPricingMode,
    pricesIncludeVat: quote.pricesIncludeVat,
    standardVatRateBps: quote.standardVatRateBps,
    totalKes: quote.total.toString(),
    validUntil: quote.validUntil.toISOString(),
    convertedOrderId: quote.convertedOrderId,
  };
}

async function createQuoteNumber(
  tx: Prisma.TransactionClient,
): Promise<string> {
  const year = new Date().getUTCFullYear();
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const quoteNumber = `QUO-${year}-${randomBytes(4).toString("hex").toUpperCase()}`;
    const exists = await tx.quote.findUnique({
      where: { quoteNumber },
      select: { id: true },
    });
    if (!exists) {
      return quoteNumber;
    }
  }
  throw new QuoteActionError("A quote reference could not be generated.");
}

function revalidateQuoteViews(quoteNumber?: string, orderNumber?: string): void {
  for (const path of [
    "/admin/quotes",
    "/dashboard/customer",
    "/admin/orders",
  ]) {
    revalidatePath(path);
  }
  if (quoteNumber) {
    revalidatePath(`/admin/quotes/${quoteNumber}`);
    revalidatePath(
      `/quotes/${encodeURIComponent(quoteNumber)}/document`,
    );
  }
  if (orderNumber) {
    revalidatePath(`/orders/${encodeURIComponent(orderNumber)}/receipt`);
  }
}

type QuoteEmailTarget = {
  id: string;
  quoteNumber: string;
  customerName: string;
  customerEmail: string;
  total: Prisma.Decimal;
  validUntil: Date;
};

async function sendQuoteEmailAndAudit(
  actor: { id: string; role: UserRole },
  quote: QuoteEmailTarget,
): Promise<EmailDeliveryResult> {
  let result: EmailDeliveryResult;
  try {
    result = await sendCustomerQuoteEmail({
      name: quote.customerName,
      email: quote.customerEmail,
      quoteNumber: quote.quoteNumber,
      totalKes: quote.total.toFixed(2),
      validUntil: quote.validUntil.toISOString().slice(0, 10),
      documentUrl: createQuoteDocumentUrl(quote.quoteNumber, quote.id),
    });
  } catch (caughtError: unknown) {
    console.error("Quote email dispatch failed.", {
      errorName:
        caughtError instanceof Error ? caughtError.name : "UnknownError",
    });
    result = "FAILED";
  }

  await prisma.$transaction(async (tx) => {
    await writeAuditLog(tx, {
      actorId: actor.id,
      actorRole: actor.role,
      action: "QUOTE_EMAIL_DELIVERY_ATTEMPT",
      targetEntity: "Quote",
      targetId: quote.id,
      metadata: {
        quoteNumber: quote.quoteNumber,
        channel: "EMAIL",
        result,
      },
    });
  });
  return result;
}

function quoteEmailFeedback(result: EmailDeliveryResult): string {
  if (result === "SENT") {
    return "Resend accepted the email.";
  }
  if (result === "FAILED") {
    return "Email delivery failed. You can retry it.";
  }
  return "Email delivery is not configured.";
}

export async function saveDraftQuoteAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("quotes");
  const parsed = draftFormSchema.safeParse({
    quoteId: formString(formData, "quoteId"),
    surveyId: formString(formData, "surveyId"),
    customerName: formString(formData, "customerName"),
    customerEmail: formString(formData, "customerEmail"),
    customerPhone: formString(formData, "customerPhone"),
    county: formString(formData, "county"),
    town: formString(formData, "town"),
    itemsJson: formString(formData, "itemsJson"),
    installationFee: formString(formData, "installationFee"),
    installationFeeTaxCategory:
      formString(formData, "installationFeeTaxCategory") || "STANDARD_16",
    validUntil: formString(formData, "validUntil"),
    notes: formString(formData, "notes"),
  });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Enter valid quote details.",
      success: null,
    };
  }

  let quoteNumber = "";
  try {
    quoteNumber = await prisma.$transaction(async (tx) => {
      const normalized = await prepareDraft(tx, actor.role, parsed.data);
      if (parsed.data.quoteId) {
        const existing = await tx.quote.findFirst({
          where: { id: parsed.data.quoteId, status: "DRAFT" },
        });
        if (!existing) {
          throw new QuoteActionError("Only draft quotes can be edited.");
        }
        const updated = await tx.quote.update({
          where: { id: existing.id },
          data: normalized,
        });
        await writeAuditLog(tx, {
          actorId: actor.id,
          actorRole: actor.role,
          action: "QUOTE_UPDATED",
          targetEntity: "Quote",
          targetId: existing.id,
          metadata: {
            before: quoteSnapshot(existing),
            after: quoteSnapshot(updated),
          },
        });
        return updated.quoteNumber;
      }

      const created = await tx.quote.create({
        data: {
          ...normalized,
          quoteNumber: await createQuoteNumber(tx),
          createdById: actor.id,
          status: "DRAFT",
        },
      });
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "QUOTE_CREATED",
        targetEntity: "Quote",
        targetId: created.id,
        metadata: { after: quoteSnapshot(created) },
      });
      return created.quoteNumber;
    });
  } catch (error: unknown) {
    return quoteError(error);
  }

  revalidateQuoteViews(quoteNumber);
  return { error: null, success: `Draft ${quoteNumber} saved.` };
}

const quoteIdSchema = z.string().trim().min(1).max(191);

export async function markQuoteSentAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("quotes");
  const quoteId = quoteIdSchema.safeParse(formString(formData, "quoteId"));
  if (!quoteId.success) {
    return { error: "Choose a quote.", success: null };
  }
  let quoteToEmail: QuoteEmailTarget;
  try {
    quoteToEmail = await prisma.$transaction(async (tx) => {
      const quote = await tx.quote.findUnique({
        where: { id: quoteId.data },
      });
      if (!quote || quote.status !== "DRAFT") {
        throw new QuoteActionError("Only draft quotes can be sent.");
      }
      if (quote.validUntil <= new Date() || !quote.total.gt(0)) {
        throw new QuoteActionError(
          "Add priced items and choose a future expiry date before sending.",
        );
      }
      const storedLines = parseStoredQuoteItems(quote.itemsJson);
      const persistedLineSubtotal = storedLines.reduce(
        (subtotal, line) =>
          subtotal.plus(
            new Prisma.Decimal(line.unitPrice).mul(line.quantity),
          ),
        new Prisma.Decimal(0),
      );
      const taxLines: TaxSnapshotLine[] = [
        ...storedLines.map((line) => ({
          amountCents: decimalKesToCents(
            new Prisma.Decimal(line.unitPrice)
              .mul(line.quantity)
              .toFixed(2),
          ),
          taxCategory: line.taxCategory ?? "STANDARD_16",
          taxAmountCents: decimalKesToCents(line.taxAmount ?? "0.00"),
        })),
        {
          amountCents: decimalKesToCents(quote.installationFee.toFixed(2)),
          taxCategory: quote.installationFeeTaxCategory,
          taxAmountCents: decimalKesToCents(
            quote.installationFeeTaxAmount.toFixed(2),
          ),
        },
      ];
      const taxBreakdown = summarizeTaxSnapshots(
        taxLines,
        quote.vatEnabled,
        quote.vatPricingMode,
        quote.standardVatRateBps,
      );
      if (
        !persistedLineSubtotal.eq(quote.subtotalKes) ||
        !new Prisma.Decimal(
          centsToDecimalKes(taxBreakdown.taxAmountCents),
        ).eq(quote.vatAmountKes) ||
        !new Prisma.Decimal(
          centsToDecimalKes(taxBreakdown.totalCents),
        ).eq(quote.total)
      ) {
        throw new QuoteActionError(
          "Quote totals do not match the saved line items and tax breakdown. Reopen and save the draft again.",
        );
      }
      const updated = await tx.quote.updateMany({
        where: { id: quote.id, status: "DRAFT" },
        data: { status: "SENT" },
      });
      if (updated.count !== 1) {
        throw new QuoteActionError("This quote changed before it could be sent.");
      }
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "QUOTE_SENT",
        targetEntity: "Quote",
        targetId: quote.id,
        metadata: {
          before: quoteSnapshot(quote),
          after: { ...quoteSnapshot(quote), status: "SENT" },
        },
      });
      return {
        id: quote.id,
        quoteNumber: quote.quoteNumber,
        customerName: quote.customerName,
        customerEmail: quote.customerEmail,
        total: quote.total,
        validUntil: quote.validUntil,
      };
    });
  } catch (error: unknown) {
    return quoteError(error);
  }

  let emailResult: EmailDeliveryResult;
  try {
    emailResult = await sendQuoteEmailAndAudit(actor, quoteToEmail);
  } catch (error: unknown) {
    return quoteError(error);
  }
  revalidateQuoteViews(quoteToEmail.quoteNumber);
  return {
    error: null,
    success: `Quote ${quoteToEmail.quoteNumber} marked as sent. ${quoteEmailFeedback(emailResult)}`,
  };
}

export async function resendQuoteEmailAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("quotes");
  const quoteId = quoteIdSchema.safeParse(formString(formData, "quoteId"));
  if (!quoteId.success) {
    return { error: "Choose a quote.", success: null };
  }

  try {
    const quote = await prisma.quote.findFirst({
      where: { id: quoteId.data, status: { in: ["SENT", "ACCEPTED"] } },
      select: {
        id: true,
        quoteNumber: true,
        customerName: true,
        customerEmail: true,
        total: true,
        validUntil: true,
      },
    });
    if (!quote) {
      throw new QuoteActionError(
        "Only sent or accepted quotes can be emailed again.",
      );
    }

    const result = await sendQuoteEmailAndAudit(actor, quote);
    revalidateQuoteViews(quote.quoteNumber);
    return {
      error: null,
      success: `Quote ${quote.quoteNumber} email attempt recorded. ${quoteEmailFeedback(result)}`,
    };
  } catch (error: unknown) {
    return quoteError(error);
  }
}

export async function markQuoteAcceptedAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("quotes");
  const quoteId = quoteIdSchema.safeParse(formString(formData, "quoteId"));
  if (!quoteId.success) {
    return { error: "Choose a quote.", success: null };
  }
  let acceptance:
    | { quoteNumber: string; expired: true }
    | {
        quoteNumber: string;
        expired: false;
        id: string;
        name: string;
        email: string;
        totalKes: string;
      };
  try {
    acceptance = await prisma.$transaction(async (tx) => {
      const quote = await tx.quote.findUnique({
        where: { id: quoteId.data },
      });
      if (!quote || quote.status !== "SENT") {
        throw new QuoteActionError("Only sent quotes can be accepted.");
      }
      if (quote.validUntil <= new Date()) {
        const expired = await tx.quote.updateMany({
          where: { id: quote.id, status: "SENT" },
          data: { status: "EXPIRED" },
        });
        if (expired.count !== 1) {
          throw new QuoteActionError("This quote changed before expiry was recorded.");
        }
        await writeAuditLog(tx, {
          actorId: actor.id,
          actorRole: actor.role,
          action: "QUOTE_EXPIRED",
          targetEntity: "Quote",
          targetId: quote.id,
          metadata: {
            before: quoteSnapshot(quote),
            after: { ...quoteSnapshot(quote), status: "EXPIRED" },
          },
        });
        return { quoteNumber: quote.quoteNumber, expired: true };
      }
      const updated = await tx.quote.updateMany({
        where: { id: quote.id, status: "SENT" },
        data: { status: "ACCEPTED" },
      });
      if (updated.count !== 1) {
        throw new QuoteActionError("This quote changed before acceptance.");
      }
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "QUOTE_ACCEPTED",
        targetEntity: "Quote",
        targetId: quote.id,
        metadata: {
          before: quoteSnapshot(quote),
          after: { ...quoteSnapshot(quote), status: "ACCEPTED" },
        },
      });
      return {
        quoteNumber: quote.quoteNumber,
        expired: false,
        id: quote.id,
        name: quote.customerName,
        email: quote.customerEmail,
        totalKes: quote.total.toFixed(2),
      };
    });
  } catch (error: unknown) {
    return quoteError(error);
  }

  if (!acceptance.expired) {
    try {
      await notifyQuoteAccepted({
        name: acceptance.name,
        email: acceptance.email,
        quoteNumber: acceptance.quoteNumber,
        totalKes: acceptance.totalKes,
        documentUrl: createQuoteDocumentUrl(
          acceptance.quoteNumber,
          acceptance.id,
        ),
      });
    } catch (error: unknown) {
      console.warn("Accepted quote notification could not be prepared.", {
        notification: "quote_accepted",
        result: "failed",
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
    }
  }
  revalidateQuoteViews(acceptance.quoteNumber);
  return acceptance.expired
    ? {
        error: "This quote has expired and cannot be accepted.",
        success: null,
      }
    : {
        error: null,
        success: `Quote ${acceptance.quoteNumber} marked as accepted.`,
      };
}

function makeOrderNumber(): string {
  return `ORD-${Date.now().toString(36).toUpperCase()}-${randomBytes(3)
    .toString("hex")
    .toUpperCase()}`;
}

export async function convertAcceptedQuoteAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("quotes");
  const parsed = z
    .object({
      quoteId: quoteIdSchema,
      paymentMethod: z.enum(["MPESA", "CASH"]),
    })
    .safeParse({
      quoteId: formString(formData, "quoteId"),
      paymentMethod: formString(formData, "paymentMethod"),
    });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Choose a quote and payment method.",
      success: null,
    };
  }

  let convertedOrder: {
    id: string;
    quoteId: string;
    quoteNumber: string;
    orderNumber: string;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    paymentMethod: "MPESA" | "CASH";
    totalKes: string;
    items: Array<{
      name: string;
      quantity: number;
      unitPriceKes: string;
      lineTotalKes: string;
    }>;
  };
  try {
    convertedOrder = await prisma.$transaction(async (tx) => {
      const quote = await tx.quote.findUnique({
        where: { id: parsed.data.quoteId },
        include: { survey: { select: { propertyAddress: true } } },
      });
      if (!quote || !canConvertAcceptedQuote(quote.status, quote.convertedOrderId)) {
        throw new QuoteActionError(
          "Only an accepted quote that has not been converted can create an order.",
        );
      }
      if (quote.validUntil <= new Date()) {
        throw new QuoteActionError("This accepted quote has expired.");
      }

      const lines = parseStoredQuoteItems(quote.itemsJson);
      if (lines.length === 0 && quote.installationFee.isZero()) {
        throw new QuoteActionError("This quote has no priced items to convert.");
      }
      if (
        parsed.data.paymentMethod === "MPESA" &&
        !isValidMpesaQuoteAmount(quote.total)
      ) {
        throw new QuoteActionError(
          "M-Pesa requires a whole-KES total within the Daraja limit. Revise the quote or select cash.",
        );
      }

      const requiredStock = getRequiredQuoteProductQuantities(lines);
      const productIds = [...requiredStock.keys()];
      if (productIds.length) {
        const activeProducts = await tx.product.findMany({
          where: { id: { in: productIds }, deletedAt: null },
          select: { id: true, stockCount: true },
        });
        if (activeProducts.length !== productIds.length) {
          throw new QuoteActionError(
            "A quoted catalog item is no longer active. Revise the quote before converting it.",
          );
        }
        const stockByProductId = new Map(
          activeProducts.map((product) => [product.id, product.stockCount]),
        );
        if (!hasSufficientQuoteStock(requiredStock, stockByProductId)) {
          throw new QuoteActionError(
            "There is not enough stock to convert this quote. Update the quote quantities or restock the item, then try again.",
          );
        }
      }

      const number = makeOrderNumber();
      const order = await tx.order.create({
        data: {
          orderNumber: number,
          customerId: quote.customerId,
          customerName: quote.customerName,
          customerEmail: quote.customerEmail,
          customerPhone: quote.customerPhone,
          deliveryAddress:
            quote.survey?.propertyAddress ??
            `Site location to be confirmed: ${quote.town}, ${quote.county}`,
          deliveryCounty: quote.county,
          status:
            parsed.data.paymentMethod === "CASH"
              ? "PENDING_CASH"
              : "PENDING_PAYMENT",
          paymentMethod: parsed.data.paymentMethod,
          subtotalKes: quote.subtotalKes.plus(quote.installationFee),
          vatAmountKes: quote.vatAmountKes,
          taxSummaryJson: quote.taxSummaryJson,
          vatEnabled: quote.vatEnabled,
          vatPricingMode: quote.vatPricingMode,
          pricesIncludeVat: quote.pricesIncludeVat,
          standardVatRateBps: quote.standardVatRateBps,
          total: quote.total,
        },
      });

      const orderItems: Prisma.OrderItemCreateManyInput[] = lines.map((line) =>
        line.type === "PRODUCT"
          ? {
              orderId: order.id,
              itemType: "PRODUCT" as const,
              productId: line.productId,
              quantity: line.quantity,
              unitPrice: new Prisma.Decimal(line.unitPrice),
              taxCategory: line.taxCategory ?? "STANDARD_16",
              taxAmount: new Prisma.Decimal(line.taxAmount ?? "0.00"),
            }
          : {
              orderId: order.id,
              itemType: "SERVICE" as const,
              serviceDescription: line.description,
              quantity: line.quantity,
              unitPrice: new Prisma.Decimal(line.unitPrice),
              taxCategory: line.taxCategory ?? "STANDARD_16",
              taxAmount: new Prisma.Decimal(line.taxAmount ?? "0.00"),
            },
      );
      if (!quote.installationFee.isZero()) {
        orderItems.push({
          orderId: order.id,
          itemType: "SERVICE",
          serviceDescription: "Installation and commissioning",
          quantity: 1,
          unitPrice: quote.installationFee,
          taxCategory: quote.installationFeeTaxCategory,
          taxAmount: quote.installationFeeTaxAmount,
        });
      }
      if (orderItems.length) {
        await tx.orderItem.createMany({ data: orderItems });
      }
      const notificationItems = lines.map((line) => {
        const unitPrice = new Prisma.Decimal(line.unitPrice);
        return {
          name: line.description,
          quantity: line.quantity,
          unitPriceKes: unitPrice.toFixed(2),
          lineTotalKes: unitPrice.mul(line.quantity).toFixed(2),
        };
      });
      if (!quote.installationFee.isZero()) {
        notificationItems.push({
          name: "Installation and commissioning",
          quantity: 1,
          unitPriceKes: quote.installationFee.toFixed(2),
          lineTotalKes: quote.installationFee.toFixed(2),
        });
      }

      const converted = await tx.quote.updateMany({
        where: {
          id: quote.id,
          status: "ACCEPTED",
          convertedOrderId: null,
        },
        data: {
          status: "CONVERTED",
          convertedOrderId: order.id,
        },
      });
      if (converted.count !== 1) {
        throw new QuoteActionError(
          "This quote was converted by another action. No duplicate order was kept.",
        );
      }

      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "QUOTE_CONVERTED",
        targetEntity: "Quote",
        targetId: quote.id,
        metadata: {
          before: quoteSnapshot(quote),
          after: {
            ...quoteSnapshot(quote),
            status: "CONVERTED",
            convertedOrderId: order.id,
          },
        },
      });
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "ORDER_CREATED_FROM_QUOTE",
        targetEntity: "Order",
        targetId: order.id,
        metadata: {
          orderNumber: order.orderNumber,
          quoteId: quote.id,
          quoteNumber: quote.quoteNumber,
          paymentMethod: order.paymentMethod,
          status: order.status,
          totalKes: order.total.toString(),
        },
      });
      return {
        id: order.id,
        quoteId: quote.id,
        quoteNumber: quote.quoteNumber,
        orderNumber: order.orderNumber,
        customerName: quote.customerName,
        customerEmail: quote.customerEmail,
        customerPhone: quote.customerPhone,
        paymentMethod: order.paymentMethod,
        totalKes: order.total.toFixed(2),
        items: notificationItems,
      };
    });
  } catch (error: unknown) {
    return quoteError(error);
  }

  let paymentPrompt: StkPushResult | null = null;
  if (convertedOrder.paymentMethod === "MPESA") {
    try {
      paymentPrompt = await initiateMpesaStkPush({
        phone: convertedOrder.customerPhone,
        amountKes: Number(convertedOrder.totalKes),
        accountReference: convertedOrder.orderNumber
          .replace(/[^A-Za-z0-9.-]/g, "")
          .slice(0, 12),
        transactionDesc: "Quote order",
      });
    } catch (error: unknown) {
      console.error("M-Pesa initiation failed for a quote order.", {
        orderId: convertedOrder.id,
        errorName:
          error instanceof Error ? error.name : "UnknownError",
      });
      let reopened = false;
      try {
        reopened = await prisma.$transaction(async (tx) => {
          const cancelled = await tx.order.updateMany({
            where: {
              id: convertedOrder.id,
              status: "PENDING_PAYMENT",
              mpesaCheckoutRequestId: null,
            },
            data: { status: "CANCELLED" },
          });
          if (cancelled.count !== 1) {
            return false;
          }
          const quoteReopened = await tx.quote.updateMany({
            where: {
              id: convertedOrder.quoteId,
              status: "CONVERTED",
              convertedOrderId: convertedOrder.id,
            },
            data: { status: "ACCEPTED", convertedOrderId: null },
          });
          if (quoteReopened.count !== 1) {
            throw new QuoteActionError(
              "The quote could not be reopened after M-Pesa initiation failed.",
            );
          }
          await writeAuditLog(tx, {
            actorId: actor.id,
            actorRole: actor.role,
            action: "QUOTE_CONVERSION_PAYMENT_FAILED",
            targetEntity: "Quote",
            targetId: convertedOrder.quoteId,
            metadata: {
              quoteNumber: convertedOrder.quoteNumber,
              orderId: convertedOrder.id,
            },
          });
          await writeAuditLog(tx, {
            actorId: actor.id,
            actorRole: actor.role,
            action: "ORDER_CANCELLED",
            targetEntity: "Order",
            targetId: convertedOrder.id,
            metadata: {
              orderNumber: convertedOrder.orderNumber,
              reason: "M-Pesa initiation failed",
              reasonCode: "PAYMENT_FAILURE",
              before: { status: "PENDING_PAYMENT" },
              after: { status: "CANCELLED" },
            },
          });
          return true;
        });
      } catch (compensationError: unknown) {
        console.error("Could not roll back a failed quote order conversion.", {
          orderId: convertedOrder.id,
          errorName:
            compensationError instanceof Error
              ? compensationError.name
              : "UnknownError",
        });
      }
      revalidatePath("/admin/quotes");
      revalidatePath("/admin/orders");
      return {
        error: reopened
          ? "M-Pesa initiation could not be confirmed. The order was cancelled and the quote reopened; verify Daraja activity before retrying."
          : `M-Pesa could not be started for order ${convertedOrder.orderNumber}. Contact support before retrying.`,
        success: null,
      };
    }

    try {
      const linked = await prisma.order.updateMany({
        where: {
          id: convertedOrder.id,
          status: "PENDING_PAYMENT",
          paymentMethod: "MPESA",
        },
        data: { mpesaCheckoutRequestId: paymentPrompt.checkoutRequestId },
      });
      if (linked.count !== 1) {
        throw new Error("Order status changed before the STK request was linked.");
      }
    } catch (error: unknown) {
      console.error("Could not save the M-Pesa request reference for a quote order.", {
        orderId: convertedOrder.id,
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      revalidatePath("/admin/orders");
      return {
        error: `The M-Pesa request may have been sent, but its order reference could not be saved. Contact support with order ${convertedOrder.orderNumber}; do not convert the quote again.`,
        success: null,
      };
    }
  }

  await notifyOrderCreated({
    name: convertedOrder.customerName,
    email: convertedOrder.customerEmail,
    phone: convertedOrder.customerPhone,
    orderNumber: convertedOrder.orderNumber,
    paymentMethod: convertedOrder.paymentMethod,
    totalKes: convertedOrder.totalKes,
    items: convertedOrder.items,
  });

  revalidateQuoteViews(undefined, convertedOrder.orderNumber);
  const paymentMessage = paymentPrompt
    ? paymentPrompt.simulated
      ? "Local sandbox simulation created; no handset prompt was sent."
      : "M-Pesa payment request sent to the customer."
    : "";
  return {
    error: null,
    success: `Order ${convertedOrder.orderNumber} created from quote.${paymentMessage ? ` ${paymentMessage}` : ""}`,
  };
}
