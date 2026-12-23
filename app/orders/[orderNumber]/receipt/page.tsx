import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import {
  OrderReceiptDocument,
  type OrderReceiptView,
} from "@/components/orders/OrderReceiptDocument";
import { getCurrentUser } from "@/lib/auth";
import { verifyOrderReceiptAccessToken } from "@/lib/order-receipt-access";
import { getOrderDocumentPresentation } from "@/lib/order-receipt-policy";
import { prisma } from "@/lib/prisma";
import { hasMinRole } from "@/lib/rbac";
import { getSiteSettingsOrDefault } from "@/lib/site-settings";
import {
  decimalKesToCents,
  summarizeTaxSnapshots,
} from "@/lib/tax";

export const dynamic = "force-dynamic";

const orderNumberSchema = z.string().trim().min(1).max(191);

function formatDateTime(value: Date): string {
  return new Intl.DateTimeFormat("en-KE", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Nairobi",
  }).format(value);
}

function getReceiptItemSection(
  category: string | null | undefined,
): "EQUIPMENT" | "BOS" {
  const normalizedCategory = category?.trim().toLowerCase() ?? "";
  const bosCategoryTerms = [
    "bos",
    "balance of system",
    "protection",
    "controller",
    "cable",
    "accessor",
    "mount",
  ];

  return bosCategoryTerms.some((term) => normalizedCategory.includes(term))
    ? "BOS"
    : "EQUIPMENT";
}

export async function generateMetadata(): Promise<Metadata> {
  const siteSettings = await getSiteSettingsOrDefault();
  return {
    title: `Order Invoice or Receipt | ${siteSettings.companyName}`,
    description: `View or print your ${siteSettings.companyName} order invoice or payment receipt.`,
    robots: { index: false, follow: false },
  };
}

export default async function OrderReceiptPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderNumber: string }>;
  searchParams: Promise<{ access?: string | string[] }>;
}) {
  const [routeParams, query] = await Promise.all([params, searchParams]);
  const parsedOrderNumber = orderNumberSchema.safeParse(routeParams.orderNumber);
  if (!parsedOrderNumber.success) {
    notFound();
  }

  const token = typeof query.access === "string" ? query.access : null;
  const tokenOrderId = verifyOrderReceiptAccessToken(token);
  const [currentUser, siteSettings] = await Promise.all([
    getCurrentUser(),
    getSiteSettingsOrDefault(),
  ]);
  const canViewAsStaff =
    currentUser?.user.isActive === true &&
    hasMinRole(currentUser.user.role, "SALES_AGENT");
  const accessConditions: { customerId?: string; id?: string }[] = [];
  if (currentUser && !canViewAsStaff) {
    accessConditions.push({ customerId: currentUser.user.id });
  }
  if (tokenOrderId) {
    accessConditions.push({ id: tokenOrderId });
  }
  if (accessConditions.length === 0 && !canViewAsStaff) {
    notFound();
  }

  const order = await prisma.order.findFirst({
    where: {
      orderNumber: parsedOrderNumber.data,
      deletedAt: null,
      ...(canViewAsStaff ? {} : { OR: accessConditions }),
    },
    select: {
      customerName: true,
      deliveryCounty: true,
      orderNumber: true,
      receiptNumber: true,
      status: true,
      paymentMethod: true,
      subtotalKes: true,
      vatAmountKes: true,
      taxSummaryJson: true,
      vatEnabled: true,
      vatPricingMode: true,
      pricesIncludeVat: true,
      standardVatRateBps: true,
      total: true,
      etimsInvoiceNumber: true,
      etimsCreditNoteNumber: true,
      refundedTotal: true,
      mpesaReceiptNumber: true,
      cashReceiptReference: true,
      paidAt: true,
      createdAt: true,
      refunds: {
        where: { status: "APPROVED" },
        select: {
          amount: true,
          method: true,
          reference: true,
          requestedAt: true,
        },
        orderBy: { requestedAt: "desc" },
      },
      items: {
        select: {
          itemType: true,
          serviceDescription: true,
          quantity: true,
          unitPrice: true,
          taxCategory: true,
          taxAmount: true,
          product: { select: { name: true, sku: true, category: true } },
          kit: { select: { name: true } },
        },
      },
      installationRecord: {
        select: {
          commissioningStatus: true,
          commissionedAt: true,
          handedOverAt: true,
          warrantyStartAt: true,
          warrantyEndAt: true,
          warrantyNotes: true,
          handoverNotes: true,
          equipmentSerials: {
            select: { equipmentType: true, serialNumber: true },
            orderBy: { equipmentType: "asc" },
          },
        },
      },
    },
  });
  if (!order) {
    notFound();
  }

  const documentPresentation = getOrderDocumentPresentation(
    order.status,
    order.receiptNumber,
    order.orderNumber,
  );
  if (!documentPresentation) {
    notFound();
  }
  const paid = documentPresentation.kind === "PAYMENT_RECEIPT";

  const items = order.items.map((item) => ({
    name:
      item.product?.name ??
      item.kit?.name ??
      item.serviceDescription ??
      "Solar item",
    sku:
      item.product?.sku ??
      (item.itemType === "KIT"
        ? "KIT"
        : item.itemType === "SERVICE"
          ? "SERVICE"
          : "—"),
    section:
      item.itemType === "SERVICE"
        ? ("SERVICES" as const)
        : getReceiptItemSection(item.product?.category),
    itemType: item.itemType,
    quantity: item.quantity,
    unitPriceKes: Number(item.unitPrice),
    lineTotalKes: Number(item.unitPrice.mul(item.quantity)),
    taxCategory: item.taxCategory,
    taxAmountKes: Number(item.taxAmount),
  }));
  const subtotalKes = items
    .filter((item) => item.itemType !== "SERVICE")
    .reduce((sum, item) => sum + item.lineTotalKes, 0);
  const installationDeliveryKes = items
    .filter(
      (item) =>
        item.itemType === "SERVICE" &&
        /\b(install(?:ation)?|delivery)\b/i.test(item.name),
    )
    .reduce((sum, item) => sum + item.lineTotalKes, 0);
  const otherServicesKes = items
    .filter(
      (item) =>
        item.itemType === "SERVICE" &&
        !/\b(install(?:ation)?|delivery)\b/i.test(item.name),
    )
    .reduce((sum, item) => sum + item.lineTotalKes, 0);
  const totalKes = Number(order.total);
  const refundedTotalKes = Number(order.refundedTotal);
  const taxBreakdown = summarizeTaxSnapshots(
    order.items.map((item) => ({
      amountCents: decimalKesToCents(
        item.unitPrice.mul(item.quantity).toFixed(2),
      ),
      taxCategory: item.taxCategory,
      taxAmountCents: decimalKesToCents(item.taxAmount.toFixed(2)),
    })),
    order.vatEnabled,
    order.vatPricingMode,
    order.standardVatRateBps,
  );
  if (
    taxBreakdown.subtotalCents !== decimalKesToCents(order.subtotalKes.toFixed(2)) ||
    taxBreakdown.taxAmountCents !==
      decimalKesToCents(order.vatAmountKes.toFixed(2))
  ) {
    throw new Error("Order totals do not match the saved item tax breakdown.");
  }
  const paymentStatus =
    refundedTotalKes > 0 && refundedTotalKes >= totalKes
      ? "REFUNDED"
      : refundedTotalKes > 0
        ? "PARTIALLY_REFUNDED"
        : paid
          ? "PAID"
          : "PENDING";

  const receipt: OrderReceiptView = {
    orderNumber: order.orderNumber,
    receiptNumber: documentPresentation.receiptNumber,
    documentTitle: documentPresentation.documentTitle,
    documentBadgeLabel: documentPresentation.badgeLabel,
    documentNotice: documentPresentation.notice,
    createdAtLabel: formatDateTime(order.createdAt),
    customerName: order.customerName,
    deliveryCounty: order.deliveryCounty,
    paymentMethod: order.paymentMethod,
    paymentStatus,
    paymentStatusLabel:
      paymentStatus === "REFUNDED"
        ? "Refunded"
        : paymentStatus === "PARTIALLY_REFUNDED"
          ? "Partially refunded"
        : paid
          ? "Paid"
          : order.paymentMethod === "MPESA"
            ? "Awaiting M-Pesa payment"
            : "Cash payment pending",
    paymentReference: paid
      ? order.paymentMethod === "MPESA"
        ? order.mpesaReceiptNumber
        : order.cashReceiptReference
      : null,
    paidAtLabel: order.paidAt ? formatDateTime(order.paidAt) : null,
    totalKes,
    subtotalKes,
    installationDeliveryKes,
    otherServicesKes,
    refundedTotalKes,
    vatEnabled: order.vatEnabled,
    vatPricingMode: order.vatPricingMode,
    standardVatRateBps: order.standardVatRateBps,
    etimsInvoiceNumber: order.etimsInvoiceNumber,
    etimsCreditNoteNumber: order.etimsCreditNoteNumber,
    taxBreakdown,
    refunds: order.refunds.map((refund) => ({
      amountKes: Number(refund.amount),
      method: refund.method,
      reference: refund.reference,
      createdAtLabel: formatDateTime(refund.requestedAt),
    })),
    installationRecord: order.installationRecord
      ? {
          commissioningStatus:
            order.installationRecord.commissioningStatus,
          commissionedAtLabel: order.installationRecord.commissionedAt
            ? formatDateTime(order.installationRecord.commissionedAt)
            : null,
          handedOverAtLabel: order.installationRecord.handedOverAt
            ? formatDateTime(order.installationRecord.handedOverAt)
            : null,
          warrantyStartAtLabel: order.installationRecord.warrantyStartAt
            ? formatDateTime(order.installationRecord.warrantyStartAt)
            : null,
          warrantyEndAtLabel: order.installationRecord.warrantyEndAt
            ? formatDateTime(order.installationRecord.warrantyEndAt)
            : null,
          warrantyNotes: order.installationRecord.warrantyNotes,
          handoverNotes: order.installationRecord.handoverNotes,
          equipmentSerials:
            order.installationRecord.equipmentSerials,
        }
      : null,
    items,
  };

  return (
    <OrderReceiptDocument order={receipt} siteSettings={siteSettings} />
  );
}
