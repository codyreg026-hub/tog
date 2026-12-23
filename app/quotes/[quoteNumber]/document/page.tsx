import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import {
  QuoteDocument,
  type QuoteDocumentView,
} from "@/components/quotes/QuoteDocument";
import { getCurrentUser } from "@/lib/auth";
import {
  canAccessQuoteDocument,
  verifyQuoteDocumentAccessToken,
} from "@/lib/quote-document-access";
import { parseStoredQuoteItems } from "@/lib/quote-items";
import { prisma } from "@/lib/prisma";
import { hasMinRole } from "@/lib/roles";
import { getSiteSettingsOrDefault } from "@/lib/site-settings";
import {
  decimalKesToCents,
  summarizeTaxSnapshots,
} from "@/lib/tax";

export const dynamic = "force-dynamic";

const quoteNumberSchema = z
  .string()
  .trim()
  .regex(/^QUO-\d{4}-[A-F0-9]{8}$/);

function formatDate(value: Date): string {
  return new Intl.DateTimeFormat("en-KE", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(value);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ quoteNumber: string }>;
}): Promise<Metadata> {
  const [routeParams, siteSettings] = await Promise.all([
    params,
    getSiteSettingsOrDefault(),
  ]);
  const parsedQuoteNumber = quoteNumberSchema.safeParse(routeParams.quoteNumber);
  return {
    title: parsedQuoteNumber.success
      ? `${parsedQuoteNumber.data} | ${siteSettings.companyName}`
      : `Quote document | ${siteSettings.companyName}`,
    robots: { index: false, follow: false },
  };
}

export default async function QuoteDocumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ quoteNumber: string }>;
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const [routeParams, query, currentUser, siteSettings] = await Promise.all([
    params,
    searchParams,
    getCurrentUser(),
    getSiteSettingsOrDefault(),
  ]);
  const parsedQuoteNumber = quoteNumberSchema.safeParse(routeParams.quoteNumber);
  if (!parsedQuoteNumber.success) {
    notFound();
  }

  const token = typeof query.token === "string" ? query.token : null;
  const tokenQuoteId = verifyQuoteDocumentAccessToken(token);
  const viewer = currentUser
    ? {
        id: currentUser.user.id,
        role: currentUser.user.role,
        isActive: currentUser.user.isActive,
      }
    : null;
  const canViewAsStaff =
    viewer?.isActive === true &&
    hasMinRole(viewer.role, "SALES_AGENT");
  const accessConditions: { customerId?: string; id?: string }[] = [];
  if (!canViewAsStaff) {
    if (viewer?.isActive === true && viewer.role === "CUSTOMER") {
      accessConditions.push({ customerId: viewer.id });
    }
    if (tokenQuoteId) {
      accessConditions.push({ id: tokenQuoteId });
    }
    if (accessConditions.length === 0) {
      notFound();
    }
  }

  const quote = await prisma.quote.findFirst({
    where: {
      quoteNumber: parsedQuoteNumber.data,
      ...(canViewAsStaff ? {} : { OR: accessConditions }),
    },
    select: {
      id: true,
      quoteNumber: true,
      customerId: true,
      customerName: true,
      customerEmail: true,
      customerPhone: true,
      county: true,
      town: true,
      itemsJson: true,
      subtotalKes: true,
      installationFee: true,
      installationFeeTaxCategory: true,
      installationFeeTaxAmount: true,
      vatAmountKes: true,
      taxSummaryJson: true,
      vatEnabled: true,
      vatPricingMode: true,
      pricesIncludeVat: true,
      standardVatRateBps: true,
      total: true,
      status: true,
      validUntil: true,
      notes: true,
      createdAt: true,
    },
  });
  if (
    !quote ||
    !canAccessQuoteDocument({
      quoteId: quote.id,
      customerId: quote.customerId,
      status: quote.status,
      viewer,
      tokenQuoteId,
    })
  ) {
    notFound();
  }

  const storedLines = parseStoredQuoteItems(quote.itemsJson);
  const taxBreakdown = summarizeTaxSnapshots(
    [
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
    ],
    quote.vatEnabled,
    quote.vatPricingMode,
    quote.standardVatRateBps,
  );
  if (
    taxBreakdown.subtotalCents !==
      decimalKesToCents(
        quote.subtotalKes.plus(quote.installationFee).toFixed(2),
      ) ||
    taxBreakdown.taxAmountCents !==
      decimalKesToCents(quote.vatAmountKes.toFixed(2)) ||
    taxBreakdown.totalCents !== decimalKesToCents(quote.total.toFixed(2))
  ) {
    throw new Error("Quote totals do not match the saved item tax breakdown.");
  }

  const quoteDocument: QuoteDocumentView = {
    quoteNumber: quote.quoteNumber,
    status: quote.status,
    issuedAtLabel: formatDate(quote.createdAt),
    validUntilLabel: formatDate(quote.validUntil),
    customerName: quote.customerName,
    customerEmail: quote.customerEmail,
    customerPhone: quote.customerPhone,
    county: quote.county,
    town: quote.town,
    items: storedLines.map((line) => ({
      name: line.description,
      sku: line.type === "PRODUCT" ? line.sku : "SERVICE",
      type: line.type === "PRODUCT" ? "Equipment" : "Service",
      taxCategory: line.taxCategory ?? "STANDARD_16",
      taxAmountKes: Number(line.taxAmount ?? "0.00"),
      quantity: line.quantity,
      unitPriceKes: new Prisma.Decimal(line.unitPrice).toNumber(),
      lineTotalKes: new Prisma.Decimal(line.unitPrice)
        .mul(line.quantity)
        .toNumber(),
    })),
    subtotalKes: Number(quote.subtotalKes),
    installationFeeKes: Number(quote.installationFee),
    totalKes: Number(quote.total),
    vatEnabled: quote.vatEnabled,
    vatPricingMode: quote.vatPricingMode,
    standardVatRateBps: quote.standardVatRateBps,
    taxBreakdown,
    notes: quote.notes,
  };

  return (
    <QuoteDocument quote={quoteDocument} siteSettings={siteSettings} />
  );
}
