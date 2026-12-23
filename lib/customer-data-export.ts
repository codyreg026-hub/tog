import "server-only";

import type { Prisma } from "@prisma/client";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";

export const customerDataExportSelect = {
  name: true,
  email: true,
  phone: true,
  createdAt: true,
  privacyConsentAt: true,
  privacyNoticeVersion: true,
  orders: {
    select: {
      orderNumber: true,
      receiptNumber: true,
      createdAt: true,
      paidAt: true,
      status: true,
      paymentMethod: true,
      customerName: true,
      customerEmail: true,
      customerPhone: true,
      deliveryAddress: true,
      deliveryCounty: true,
      subtotalKes: true,
      vatAmountKes: true,
      taxSummaryJson: true,
      total: true,
      refundedTotal: true,
      vatEnabled: true,
      vatPricingMode: true,
      pricesIncludeVat: true,
      standardVatRateBps: true,
      mpesaReceiptNumber: true,
      cashReceiptReference: true,
      etimsInvoiceNumber: true,
      etimsCreditNoteNumber: true,
      privacyConsentAt: true,
      privacyNoticeVersion: true,
      items: {
        select: {
          itemType: true,
          quantity: true,
          unitPrice: true,
          taxCategory: true,
          taxAmount: true,
          serviceDescription: true,
          product: { select: { name: true, sku: true } },
          kit: { select: { name: true } },
        },
      },
      refunds: {
        select: {
          amount: true,
          method: true,
          reference: true,
          reasonCode: true,
          reason: true,
          status: true,
          requestedAt: true,
          approvedAt: true,
          rejectionReason: true,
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
          },
        },
      },
    },
  },
  siteSurveyBookings: {
    select: {
      bookingReference: true,
      createdAt: true,
      customerName: true,
      customerEmail: true,
      customerPhone: true,
      county: true,
      townOrEstate: true,
      propertyAddress: true,
      propertyType: true,
      roofType: true,
      preferredDate: true,
      monthlyBillKes: true,
      recommendedInverterKva: true,
      recommendedBatteryKwh: true,
      recommendedSolarKw: true,
      preferredKitSlug: true,
      notes: true,
      customerCompletionSummary: true,
      warrantyStatus: true,
      inspectionPhotoUrls: true,
      latitude: true,
      longitude: true,
      coordinateSource: true,
      gpsAccuracyMeters: true,
      privacyConsentAt: true,
      privacyNoticeVersion: true,
      locationConsentAt: true,
      status: true,
    },
  },
  customerQuotes: {
    select: {
      quoteNumber: true,
      createdAt: true,
      updatedAt: true,
      status: true,
      customerName: true,
      customerEmail: true,
      customerPhone: true,
      county: true,
      town: true,
      itemsJson: true,
      subtotalKes: true,
      installationFee: true,
      vatAmountKes: true,
      taxSummaryJson: true,
      total: true,
      notes: true,
      validUntil: true,
    },
  },
} satisfies Prisma.UserSelect;

export type CustomerDataExport = Prisma.UserGetPayload<{
  select: typeof customerDataExportSelect;
}>;

export async function getCustomerDataExport(
  userId: string,
): Promise<CustomerDataExport | null> {
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findFirst({
      where: { id: userId, role: "CUSTOMER", isActive: true },
      select: customerDataExportSelect,
    });
    if (user) {
      await writeAuditLog(tx, {
        actorId: userId,
        actorRole: "CUSTOMER",
        action: "CUSTOMER_DATA_EXPORT",
        targetEntity: "User",
        targetId: userId,
        metadata: {
          exportedAt: new Date().toISOString(),
          includes: ["account", "orders", "surveys", "quotes"],
        },
      });
    }
    return user;
  });
}
