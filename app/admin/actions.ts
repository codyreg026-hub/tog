"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit";
import { createReceiptNumber } from "@/lib/receipt-number";
import {
  canRecordEtimsNumbers,
  createEtimsAuditMetadata,
  ETIMS_CREDIT_NOTE_REASON_CODES,
} from "@/lib/etims";
import {
  decrementOrderStock,
  OrderStockError,
  restoreOrderStock,
} from "@/lib/order-stock";
import {
  getOrderCancellationKind,
  canConfirmCashPayments,
  canInitiateRefundRequest,
  createPendingRefundRequestData,
  getRefundDecisionStatus,
  isRefundAmountAllowed,
  isRefundEligibleOrder,
  ORDER_CANCELLATION_REASON_CODES,
  REFUND_REASON_CODES,
} from "@/lib/order-workflows";
import { installationRecordInputSchema } from "@/lib/installation-records";
import { prisma } from "@/lib/prisma";
import { requireAdminCapability, RoleAuthorizationError } from "@/lib/rbac";
import { hasMinRole } from "@/lib/roles";
import {
  createPaymentReceiptEmailUrl,
  notifyInstallationHandedOver,
  notifyOrderStatusUpdated,
  notifyPaymentConfirmed,
  notifyRefundDecision,
  notifyRefundRequested,
  notifySurveyAssigned,
} from "@/lib/notifications";

export type AdminActionState = {
  error: string | null;
  success: string | null;
};

const idSchema = z.string().trim().min(1).max(191);
const surveyStatusSchema = z.enum([
  "REQUESTED",
  "SCHEDULED",
  "ASSIGNED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
]);
const surveyFieldStatusSchema = z.enum(["IN_PROGRESS", "COMPLETED"]);
const warrantyStatusSchema = z.enum([
  "PENDING_CONFIRMATION",
  "WARRANTY_REGISTERED",
  "NO_WARRANTY",
  "NOT_APPLICABLE",
]);

class AdminActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdminActionError";
  }
}

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function actionError(error: unknown): AdminActionState {
  if (error instanceof AdminActionError || error instanceof OrderStockError) {
    return { error: error.message, success: null };
  }
  if (error instanceof RoleAuthorizationError) {
    return { error: error.message, success: null };
  }
  console.error("Admin action failed.", error);
  return {
    error: "The change could not be saved. Please refresh and try again.",
    success: null,
  };
}

function revalidateAdminViews(): void {
  for (const path of [
    "/admin",
    "/admin/field",
    "/admin/orders",
    "/admin/surveys",
    "/admin/quotes",
    "/dashboard/customer",
    "/track",
    "/account",
    "/orders/[orderNumber]/receipt",
  ]) {
    if (path === "/orders/[orderNumber]/receipt") {
      revalidatePath(path, "page");
    } else {
      revalidatePath(path);
    }
  }
}

export async function updateSurveyFieldAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("dispatch");
  const parsed = z
    .object({
      id: idSchema,
      status: surveyFieldStatusSchema,
      technicianNotes: z.string().trim().max(5000),
      customerCompletionSummary: z.string().trim().max(3000),
      warrantyStatus: z
        .union([warrantyStatusSchema, z.literal("")])
        .transform((value) => (value === "" ? null : value)),
    })
    .safeParse({
      id: formString(formData, "id"),
      status: formString(formData, "status"),
      technicianNotes: formString(formData, "technicianNotes"),
      customerCompletionSummary: formString(
        formData,
        "customerCompletionSummary",
      ),
      warrantyStatus: formString(formData, "warrantyStatus"),
    });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid field update.", success: null };
  }

  try {
    await prisma.$transaction(async (tx) => {
      if (actor.role !== "TECHNICIAN") {
        throw new AdminActionError("Field notes can only be updated by technicians.");
      }
      const survey = await tx.siteSurveyBooking.findUnique({
        where: { id: parsed.data.id },
      });
      if (!survey) {
        throw new AdminActionError("Site survey not found.");
      }
      if (survey.assignedTechnicianId !== actor.id) {
        throw new AdminActionError("This survey is not assigned to your account.");
      }
      if (!["SCHEDULED", "ASSIGNED", "IN_PROGRESS"].includes(survey.status)) {
        throw new AdminActionError("This survey is not active field work.");
      }
      const canStartWork =
        ["SCHEDULED", "ASSIGNED"].includes(survey.status) &&
        parsed.data.status === "IN_PROGRESS";
      const canCompleteWork =
        survey.status === "IN_PROGRESS" &&
        parsed.data.status === "COMPLETED";
      if (!canStartWork && !canCompleteWork) {
        throw new AdminActionError(
          "Move assigned work to in progress before marking it completed.",
        );
      }
      if (
        parsed.data.status === "COMPLETED" &&
        (!parsed.data.customerCompletionSummary ||
          !parsed.data.warrantyStatus)
      ) {
        throw new AdminActionError(
          "Add a customer completion summary and warranty status before completing the job.",
        );
      }

      const updated = await tx.siteSurveyBooking.updateMany({
        where: {
          id: survey.id,
          assignedTechnicianId: actor.id,
          status: survey.status,
        },
        data: {
          status: parsed.data.status,
          technicianNotes: parsed.data.technicianNotes || null,
          ...(parsed.data.status === "COMPLETED"
            ? {
                customerCompletionSummary:
                  parsed.data.customerCompletionSummary,
                warrantyStatus: parsed.data.warrantyStatus,
              }
            : {}),
        },
      });
      if (updated.count !== 1) {
        throw new AdminActionError("This survey changed while you were updating it.");
      }
    });
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidateAdminViews();
  return { error: null, success: "Field update saved." };
}

export async function updateSurveyDeskAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("surveys");
  const parsed = z
    .object({ id: idSchema, status: surveyStatusSchema })
    .safeParse({
      id: formString(formData, "id"),
      status: formString(formData, "status"),
    });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid survey status.", success: null };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const survey = await tx.siteSurveyBooking.findUnique({
        where: { id: parsed.data.id },
      });
      if (!survey) {
        throw new AdminActionError("Site survey not found.");
      }
      const allowedTransitions: Record<string, readonly string[]> = {
        REQUESTED: ["SCHEDULED", "CANCELLED"],
        ASSIGNED: ["SCHEDULED", "CANCELLED"],
        SCHEDULED: ["CANCELLED"],
      };
      if (!allowedTransitions[survey.status]?.includes(parsed.data.status)) {
        throw new AdminActionError("That survey status transition is not allowed.");
      }
      const updated = await tx.siteSurveyBooking.updateMany({
        where: { id: survey.id, status: survey.status },
        data: { status: parsed.data.status },
      });
      if (updated.count !== 1) {
        throw new AdminActionError("This survey changed while you were updating it.");
      }
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "site_survey.status_update",
        targetEntity: "SiteSurveyBooking",
        targetId: survey.id,
        metadata: {
          previousStatus: survey.status,
          nextStatus: parsed.data.status,
        },
      });
    });
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidateAdminViews();
  return { error: null, success: "Survey status updated." };
}

export async function assignSurveyTechnicianAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("surveys");
  const parsed = z
    .object({ id: idSchema, technicianId: idSchema })
    .safeParse({
      id: formString(formData, "id"),
      technicianId: formString(formData, "technicianId"),
    });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid assignment.", success: null };
  }

  try {
    const assignedSurvey = await prisma.$transaction(async (tx) => {
      const [survey, technician] = await Promise.all([
        tx.siteSurveyBooking.findUnique({ where: { id: parsed.data.id } }),
        tx.user.findUnique({
          where: { id: parsed.data.technicianId },
          select: { id: true, role: true, isActive: true },
        }),
      ]);
      if (!survey) {
        throw new AdminActionError("Site survey not found.");
      }
      if (!technician || technician.role !== "TECHNICIAN" || !technician.isActive) {
        throw new AdminActionError("Choose an active technician account.");
      }
      if (survey.status === "COMPLETED" || survey.status === "CANCELLED") {
        throw new AdminActionError("Closed surveys cannot be assigned.");
      }
      const updated = await tx.siteSurveyBooking.updateMany({
        where: {
          id: survey.id,
          status: survey.status,
          assignedTechnicianId: survey.assignedTechnicianId,
        },
        data: {
          assignedTechnicianId: technician.id,
          status: survey.status === "REQUESTED" ? "ASSIGNED" : survey.status,
        },
      });
      if (updated.count !== 1) {
        throw new AdminActionError("This survey changed while you were assigning it.");
      }
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "site_survey.technician_assigned",
        targetEntity: "SiteSurveyBooking",
        targetId: survey.id,
        metadata: {
          previousTechnicianId: survey.assignedTechnicianId,
          assignedTechnicianId: technician.id,
          previousStatus: survey.status,
          nextStatus: survey.status === "REQUESTED" ? "ASSIGNED" : survey.status,
        },
      });
      return {
        surveyNumber: survey.bookingReference,
        name: survey.customerName,
        email: survey.customerEmail,
        phone: survey.customerPhone,
        preferredDate: survey.preferredDate.toISOString().slice(0, 10),
        county: survey.county,
        townOrEstate: survey.townOrEstate,
      };
    });
    await notifySurveyAssigned(assignedSurvey);
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidateAdminViews();
  return { error: null, success: "Technician assigned." };
}

export async function updateOrderFulfillmentAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("orders");
  const parsed = z
    .object({
      id: idSchema,
      status: z.enum(["DISPATCHED", "DELIVERED"]),
    })
    .safeParse({
      id: formString(formData, "id"),
      status: formString(formData, "status"),
    });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid order status.", success: null };
  }

  try {
    const notification = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: parsed.data.id },
        select: {
          id: true,
          orderNumber: true,
          status: true,
          receiptNumber: true,
          customerName: true,
          customerEmail: true,
          customerPhone: true,
        },
      });
      if (!order) {
        throw new AdminActionError("Order not found.");
      }
      const canDispatch = order.status === "PAID" && parsed.data.status === "DISPATCHED";
      const canDeliver =
        order.status === "DISPATCHED" && parsed.data.status === "DELIVERED";
      if (!canDispatch && !canDeliver) {
        throw new AdminActionError("That order status transition is not allowed.");
      }
      const updated = await tx.order.updateMany({
        where: { id: order.id, status: order.status },
        data: { status: parsed.data.status },
      });
      if (updated.count !== 1) {
        throw new AdminActionError("This order changed while you were updating it.");
      }
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "order.fulfillment_update",
        targetEntity: "Order",
        targetId: order.id,
        metadata: {
          previousStatus: order.status,
          nextStatus: parsed.data.status,
        },
      });
      return {
        id: order.id,
        orderNumber: order.orderNumber,
        status: parsed.data.status,
        receiptNumber: order.receiptNumber,
        name: order.customerName,
        email: order.customerEmail,
        phone: order.customerPhone,
      };
    });
    await notifyOrderStatusUpdated({
      ...notification,
      receiptUrl: createPaymentReceiptEmailUrl(
        notification.id,
        notification.orderNumber,
        notification.status,
        notification.receiptNumber,
      ),
    });
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidateAdminViews();
  return { error: null, success: "Order fulfillment updated." };
}

export async function updateOrderInstallationAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("orders");
  if (!hasMinRole(actor.role, "SALES_AGENT")) {
    return {
      error: "Only Level 2 or higher order staff can update installation records.",
      success: null,
    };
  }
  const parsed = z
    .object({
      id: idSchema,
      commissioningStatus: z.string(),
      commissionedAt: z.string(),
      handedOverAt: z.string(),
      warrantyStartAt: z.string(),
      warrantyEndAt: z.string(),
      warrantyNotes: z.string(),
      handoverNotes: z.string(),
      inverterSerials: z.string(),
      batterySerials: z.string(),
      panelSerials: z.string(),
    })
    .safeParse({
      id: formString(formData, "id"),
      commissioningStatus: formString(formData, "commissioningStatus"),
      commissionedAt: formString(formData, "commissionedAt"),
      handedOverAt: formString(formData, "handedOverAt"),
      warrantyStartAt: formString(formData, "warrantyStartAt"),
      warrantyEndAt: formString(formData, "warrantyEndAt"),
      warrantyNotes: formString(formData, "warrantyNotes"),
      handoverNotes: formString(formData, "handoverNotes"),
      inverterSerials: formString(formData, "inverterSerials"),
      batterySerials: formString(formData, "batterySerials"),
      panelSerials: formString(formData, "panelSerials"),
    });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check the installation record.",
      success: null,
    };
  }
  const validatedRecord = installationRecordInputSchema.safeParse(parsed.data);
  if (!validatedRecord.success) {
    return {
      error:
        validatedRecord.error.issues[0]?.message ??
        "Check the commissioning, warranty, and serial details.",
      success: null,
    };
  }

  try {
    const handoverNotification = await prisma.$transaction(async (tx) => {
      const lockedOrder = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT \`id\` FROM \`Order\`
        WHERE \`id\` = ${parsed.data.id}
          AND \`deletedAt\` IS NULL
          AND \`status\` IN ('PAID', 'PROCESSING', 'DISPATCHED', 'DELIVERED', 'COMPLETED')
        FOR UPDATE
      `;
      if (lockedOrder.length !== 1) {
        throw new AdminActionError(
          "Installation records can only be updated for active paid orders.",
        );
      }
      const order = await tx.order.findUnique({
        where: { id: parsed.data.id },
        select: {
          id: true,
          orderNumber: true,
          customerName: true,
          customerEmail: true,
          customerPhone: true,
          status: true,
          receiptNumber: true,
          installationRecord: {
            include: {
              equipmentSerials: {
                select: { equipmentType: true, serialNumber: true },
              },
            },
          },
        },
      });
      if (!order) {
        throw new AdminActionError("Order not found.");
      }

      const record = validatedRecord.data;
      const before = order.installationRecord
        ? {
            commissioningStatus:
              order.installationRecord.commissioningStatus,
            commissionedAt:
              order.installationRecord.commissionedAt?.toISOString() ?? null,
            handedOverAt:
              order.installationRecord.handedOverAt?.toISOString() ?? null,
            warrantyStartAt:
              order.installationRecord.warrantyStartAt?.toISOString() ?? null,
            warrantyEndAt:
              order.installationRecord.warrantyEndAt?.toISOString() ?? null,
            equipmentSerials: order.installationRecord.equipmentSerials,
          }
        : null;
      const saved = await tx.orderInstallation.upsert({
        where: { orderId: order.id },
        create: {
          orderId: order.id,
          commissioningStatus: record.commissioningStatus,
          commissionedAt: record.commissionedAt,
          handedOverAt: record.handedOverAt,
          warrantyStartAt: record.warrantyStartAt,
          warrantyEndAt: record.warrantyEndAt,
          warrantyNotes: record.warrantyNotes || null,
          handoverNotes: record.handoverNotes || null,
          updatedById: actor.id,
        },
        update: {
          commissioningStatus: record.commissioningStatus,
          commissionedAt: record.commissionedAt,
          handedOverAt: record.handedOverAt,
          warrantyStartAt: record.warrantyStartAt,
          warrantyEndAt: record.warrantyEndAt,
          warrantyNotes: record.warrantyNotes || null,
          handoverNotes: record.handoverNotes || null,
          updatedById: actor.id,
        },
        select: { id: true },
      });
      await tx.orderEquipmentSerial.deleteMany({
        where: { installationId: saved.id },
      });
      if (record.equipmentSerials.length > 0) {
        await tx.orderEquipmentSerial.createMany({
          data: record.equipmentSerials.map((equipment) => ({
            ...equipment,
            installationId: saved.id,
          })),
        });
      }
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "order.installation_handover_update",
        targetEntity: "OrderInstallation",
        targetId: saved.id,
        metadata: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          before,
          after: {
            commissioningStatus: record.commissioningStatus,
            commissionedAt: record.commissionedAt?.toISOString() ?? null,
            handedOverAt: record.handedOverAt?.toISOString() ?? null,
            warrantyStartAt: record.warrantyStartAt?.toISOString() ?? null,
            warrantyEndAt: record.warrantyEndAt?.toISOString() ?? null,
            equipmentSerials: record.equipmentSerials,
          },
        },
      });
      if (
        record.commissioningStatus === "HANDED_OVER" &&
        order.installationRecord?.commissioningStatus !== "HANDED_OVER"
      ) {
        return {
          orderId: order.id,
          orderNumber: order.orderNumber,
          name: order.customerName,
          email: order.customerEmail,
          phone: order.customerPhone,
          status: order.status,
          receiptNumber: order.receiptNumber,
          commissioningStatus: record.commissioningStatus,
          handedOverAt: record.handedOverAt?.toISOString() ?? null,
          warrantyStartAt: record.warrantyStartAt?.toISOString() ?? null,
          warrantyEndAt: record.warrantyEndAt?.toISOString() ?? null,
          warrantyNotes: record.warrantyNotes || null,
          handoverNotes: record.handoverNotes || null,
          equipmentSerials: record.equipmentSerials,
        };
      }
      return null;
    });
    if (handoverNotification) {
      await notifyInstallationHandedOver({
        ...handoverNotification,
        receiptUrl: createPaymentReceiptEmailUrl(
          handoverNotification.orderId,
          handoverNotification.orderNumber,
          handoverNotification.status,
          handoverNotification.receiptNumber,
        ),
      });
    }
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidateAdminViews();
  return { error: null, success: "Installation and warranty record updated." };
}

export async function confirmCashOrderAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("orders");
  if (!canConfirmCashPayments(actor.role)) {
    return {
      error: "Cash payment confirmation requires an Operations Manager or Super Admin.",
      success: null,
    };
  }
  const parsed = z
    .object({
      id: idSchema,
      cashReceiptReference: z.string().trim().min(2).max(191),
    })
    .safeParse({
      id: formString(formData, "id"),
      cashReceiptReference: formString(formData, "cashReceiptReference"),
    });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Enter a receipt reference.", success: null };
  }

  try {
    const payment = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: parsed.data.id },
        select: {
          id: true,
          orderNumber: true,
          customerName: true,
          customerEmail: true,
          customerPhone: true,
          status: true,
          paymentMethod: true,
          cashReceiptReference: true,
          paidAt: true,
          total: true,
          items: {
            select: {
              itemType: true,
              productId: true,
              kitId: true,
              includedProductItemsJson: true,
              quantity: true,
            },
          },
        },
      });
      if (!order || order.paymentMethod !== "CASH" || order.status !== "PENDING_CASH") {
        throw new AdminActionError("This order is not awaiting cash confirmation.");
      }
      const paidAt = new Date();
      const claimed = await tx.order.updateMany({
        where: { id: order.id, status: "PENDING_CASH", paymentMethod: "CASH" },
        data: {
          status: "PAID",
          cashReceiptReference: parsed.data.cashReceiptReference,
          receiptNumber: createReceiptNumber(order.orderNumber, paidAt),
          paidAt,
        },
      });
      if (claimed.count !== 1) {
        throw new AdminActionError("This order was already updated.");
      }
      await decrementOrderStock(tx, order.items);
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "order.cash_payment_confirmed",
        targetEntity: "Order",
        targetId: order.id,
        metadata: {
          before: {
            status: order.status,
            paymentMethod: order.paymentMethod,
            receiptReference: order.cashReceiptReference,
            paidAt: order.paidAt?.toISOString() ?? null,
            totalKes: order.total.toString(),
          },
          after: {
            status: "PAID",
            paymentMethod: "CASH",
            receiptReference: parsed.data.cashReceiptReference,
            paidAt: paidAt.toISOString(),
            totalKes: order.total.toString(),
          },
        },
      });
      return {
        orderNumber: order.orderNumber,
        name: order.customerName,
        email: order.customerEmail,
        phone: order.customerPhone,
        amountKes: order.total.toFixed(2),
        paymentReference: parsed.data.cashReceiptReference,
      };
    });
    await notifyPaymentConfirmed({
      ...payment,
      paymentMethod: "CASH",
    });
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidateAdminViews();
  return { error: null, success: "Cash payment confirmed and stock updated." };
}

export async function cancelOrderAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("orders");
  const parsed = z
    .object({
      id: idSchema,
      reasonCode: z.enum(ORDER_CANCELLATION_REASON_CODES),
      reasonNote: z.string().trim().max(1000),
    })
    .safeParse({
      id: formString(formData, "id"),
      reasonCode: formString(formData, "reasonCode"),
      reasonNote: formString(formData, "reasonNote"),
    });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Choose a cancellation reason.",
      success: null,
    };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: parsed.data.id, deletedAt: null },
        select: {
          id: true,
          orderNumber: true,
          status: true,
          paymentMethod: true,
          paidAt: true,
          total: true,
          items: {
            select: {
              itemType: true,
              productId: true,
              kitId: true,
              includedProductItemsJson: true,
              quantity: true,
            },
          },
        },
      });
      if (!order) {
        throw new AdminActionError("Order not found.");
      }

      const cancellationKind = getOrderCancellationKind(
        actor.role,
        order.status,
      );
      if (!cancellationKind) {
        throw new AdminActionError(
          "This order cannot be cancelled by your role or at its current status.",
        );
      }
      const updated = await tx.order.updateMany({
        where: {
          id: order.id,
          status: order.status,
          deletedAt: null,
        },
        data: {
          status: "CANCELLED",
          cancelledAfterPayment: cancellationKind === "PAID",
        },
      });
      if (updated.count !== 1) {
        throw new AdminActionError("This order changed before cancellation.");
      }
      if (cancellationKind === "PAID") {
        await restoreOrderStock(tx, order.items);
      }
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "ORDER_CANCELLED",
        targetEntity: "Order",
        targetId: order.id,
        metadata: {
          before: {
            status: order.status,
            paymentMethod: order.paymentMethod,
            paidAt: order.paidAt?.toISOString() ?? null,
            totalKes: order.total.toString(),
          },
          after: {
            status: "CANCELLED",
            cancelledAfterPayment: cancellationKind === "PAID",
            stockRestored: cancellationKind === "PAID",
            reasonCode: parsed.data.reasonCode,
            reasonNote: parsed.data.reasonNote || null,
          },
          reasonCode: parsed.data.reasonCode,
        },
      });
    });
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidateAdminViews();
  return { error: null, success: "Order cancelled." };
}

export async function requestOrderRefundAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("refunds");
  if (!canInitiateRefundRequest(actor.role, actor.capabilities)) {
    return {
      error:
        "Only an Operations Manager with Orders and Refunds access can request a refund.",
      success: null,
    };
  }
  const parsed = z
    .object({
      id: idSchema,
      amount: z.string().trim().regex(/^\d{1,8}(?:\.\d{1,2})?$/),
      method: z.enum(["MPESA", "CASH"]),
      reference: z.string().trim().min(2).max(191),
      reasonCode: z.enum(REFUND_REASON_CODES),
      reason: z.string().trim().min(3).max(5000),
    })
    .safeParse({
      id: formString(formData, "id"),
      amount: formString(formData, "amount"),
      method: formString(formData, "method"),
      reference: formString(formData, "reference"),
      reasonCode: formString(formData, "reasonCode"),
      reason: formString(formData, "reason"),
    });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Enter valid refund details.",
      success: null,
    };
  }
  const amount = new Prisma.Decimal(parsed.data.amount);

  try {
    const refundNotification = await prisma.$transaction(async (tx) => {
      const lockedOrder = await tx.$queryRaw<Array<{ id: string }>>(
        Prisma.sql`SELECT \`id\` FROM \`Order\` WHERE \`id\` = ${parsed.data.id} FOR UPDATE`,
      );
      if (lockedOrder.length !== 1) {
        throw new AdminActionError("Order not found.");
      }

      const order = await tx.order.findFirst({
        where: { id: parsed.data.id, deletedAt: null },
        select: {
          id: true,
          orderNumber: true,
          status: true,
          total: true,
        },
      });
      if (!order || order.status !== "PAID") {
        throw new AdminActionError(
          "Refund requests can only be initiated for paid orders.",
        );
      }

      const reservedRefunds = await tx.refund.aggregate({
        where: {
          orderId: order.id,
          status: { in: ["APPROVED", "PENDING_APPROVAL"] },
        },
        _sum: { amount: true },
      });
      const reservedAmount =
        reservedRefunds._sum.amount ?? new Prisma.Decimal(0);
      if (!isRefundAmountAllowed(order.total, reservedAmount, amount)) {
        throw new AdminActionError(
          `Refund request must be greater than zero and no more than KES ${order.total.minus(reservedAmount).toFixed(2)}.`,
        );
      }

      const requestedAt = new Date();
      const refund = await tx.refund.create({
        data: createPendingRefundRequestData({
          orderId: order.id,
          amount,
          method: parsed.data.method,
          reference: parsed.data.reference,
          reasonCode: parsed.data.reasonCode,
          reason: parsed.data.reason,
          requestedById: actor.id,
          requestedAt,
        }),
      });
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "ORDER_REFUND_REQUESTED",
        targetEntity: "Refund",
        targetId: refund.id,
        metadata: {
          orderNumber: order.orderNumber,
          orderId: order.id,
          requestedById: actor.id,
          requestedByName: actor.name,
          requestedAt: requestedAt.toISOString(),
          before: {
            availableBalanceKes: order.total.minus(reservedAmount).toString(),
          },
          after: {
            status: "PENDING_APPROVAL",
            reservedBalanceKes: order.total
              .minus(reservedAmount)
              .minus(amount)
              .toString(),
          },
          method: refund.method,
          reference: refund.reference,
          reasonCode: refund.reasonCode,
          reason: refund.reason,
          amountKes: refund.amount.toString(),
          reservedBalanceBeforeKes: order.total.minus(reservedAmount).toString(),
          reservedBalanceAfterKes: order.total
            .minus(reservedAmount)
            .minus(amount)
            .toString(),
        },
      });
      const approvers = await tx.user.findMany({
        where: { role: "SUPER_ADMIN", isActive: true },
        select: { name: true, email: true },
      });
      return {
        orderNumber: order.orderNumber,
        amountKes: refund.amount.toFixed(2),
        method: refund.method,
        reference: refund.reference,
        reasonCode: refund.reasonCode,
        reason: refund.reason,
        requestedByName: actor.name,
        approvers,
      };
    });
    await notifyRefundRequested(refundNotification);
  } catch (error: unknown) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return {
        error: "A refund request with this method and reference already exists.",
        success: null,
      };
    }
    return actionError(error);
  }

  revalidateAdminViews();
  return {
    error: null,
    success: "Refund request submitted for Super Admin approval. No payout was sent.",
  };
}

export async function approveOrderRefundAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("refunds");
  if (actor.role !== "SUPER_ADMIN") {
    return {
      error: "Only a Super Admin can approve refund requests.",
      success: null,
    };
  }
  const parsed = z.object({ id: idSchema }).safeParse({
    id: formString(formData, "id"),
  });
  if (!parsed.success) {
    return { error: "Choose a refund request to approve.", success: null };
  }

  try {
    const refundNotification = await prisma.$transaction(async (tx) => {
      const lockedRefund = await tx.$queryRaw<Array<{ orderId: string }>>(
        Prisma.sql`SELECT \`orderId\` FROM \`Refund\` WHERE \`id\` = ${parsed.data.id} FOR UPDATE`,
      );
      const orderId = lockedRefund[0]?.orderId;
      if (!orderId) {
        throw new AdminActionError("Refund request not found.");
      }
      const lockedOrder = await tx.$queryRaw<Array<{ id: string }>>(
        Prisma.sql`SELECT \`id\` FROM \`Order\` WHERE \`id\` = ${orderId} FOR UPDATE`,
      );
      if (lockedOrder.length !== 1) {
        throw new AdminActionError("Order not found.");
      }

      const refund = await tx.refund.findUnique({
        where: { id: parsed.data.id },
        include: {
          requestedBy: {
            select: { id: true, name: true, email: true, role: true },
          },
        },
      });
      if (!refund) {
        throw new AdminActionError("Refund request not found.");
      }
      const nextStatus = getRefundDecisionStatus(
        actor.role,
        actor.id,
        refund.requestedById,
        refund.status,
        "APPROVE",
      );
      if (nextStatus !== "APPROVED") {
        throw new AdminActionError(
          refund.requestedById === actor.id
            ? "You cannot approve your own refund request."
            : "Only a different Super Admin can approve a pending request.",
        );
      }

      const order = await tx.order.findFirst({
        where: { id: orderId, deletedAt: null },
        select: {
          id: true,
          orderNumber: true,
          status: true,
          total: true,
          refundedTotal: true,
          cancelledAfterPayment: true,
          customerName: true,
          customerEmail: true,
          customerPhone: true,
          receiptNumber: true,
        },
      });
      if (
        !order ||
        !isRefundEligibleOrder(order.status, order.cancelledAfterPayment)
      ) {
        throw new AdminActionError(
          "This order is no longer eligible for refund approval.",
        );
      }

      const approvedAt = new Date();
      const updatedRefund = await tx.refund.updateMany({
        where: {
          id: refund.id,
          status: "PENDING_APPROVAL",
          requestedById: refund.requestedById,
        },
        data: {
          status: nextStatus,
          approvedById: actor.id,
          approvedAt,
        },
      });
      if (updatedRefund.count !== 1) {
        throw new AdminActionError(
          "This refund request has already been reviewed.",
        );
      }

      const approvedRefunds = await tx.refund.aggregate({
        where: { orderId: order.id, status: "APPROVED" },
        _sum: { amount: true },
      });
      const newRefundedTotal =
        approvedRefunds._sum.amount ?? new Prisma.Decimal(0);
      if (newRefundedTotal.gt(order.total)) {
        throw new AdminActionError(
          "Approved refunds exceed the paid order total.",
        );
      }
      await tx.order.update({
        where: { id: order.id },
        data: { refundedTotal: newRefundedTotal },
      });

      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "ORDER_REFUND_APPROVED",
        targetEntity: "Refund",
        targetId: refund.id,
        metadata: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          amountKes: refund.amount.toString(),
          method: refund.method,
          reference: refund.reference,
          reasonCode: refund.reasonCode,
          requestedById: refund.requestedById,
          requestedByName: refund.requestedBy.name,
          requestedByRole: refund.requestedBy.role,
          requestedAt: refund.requestedAt.toISOString(),
          approvedById: actor.id,
          approvedByName: actor.name,
          approvedByRole: actor.role,
          approvedAt: approvedAt.toISOString(),
          before: {
            status: "PENDING_APPROVAL",
            refundedTotalKes: order.refundedTotal.toString(),
          },
          after: {
            status: "APPROVED",
            refundedTotalKes: newRefundedTotal.toString(),
          },
          previousRefundedTotalKes: order.refundedTotal.toString(),
          newRefundedTotalKes: newRefundedTotal.toString(),
        },
      });
      return {
        orderId: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        receiptNumber: order.receiptNumber,
        amountKes: refund.amount.toFixed(2),
        method: refund.method,
        reference: refund.reference,
        reasonCode: refund.reasonCode,
        reason: refund.reason,
        requestedByName: refund.requestedBy.name,
        rejectionReason: null,
        recipients: [
          { name: refund.requestedBy.name, email: refund.requestedBy.email },
          { name: order.customerName, email: order.customerEmail },
        ],
      };
    });
    await notifyRefundDecision({
      ...refundNotification,
      status: "APPROVED",
      receiptUrl: createPaymentReceiptEmailUrl(
        refundNotification.orderId,
        refundNotification.orderNumber,
        refundNotification.status,
        refundNotification.receiptNumber,
      ),
    });
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidateAdminViews();
  return {
    error: null,
    success: "Refund request approved. Process the external payout now.",
  };
}

export async function rejectOrderRefundAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("refunds");
  if (actor.role !== "SUPER_ADMIN") {
    return {
      error: "Only a Super Admin can reject refund requests.",
      success: null,
    };
  }
  const parsed = z
    .object({
      id: idSchema,
      rejectionReason: z.string().trim().min(3).max(5000),
    })
    .safeParse({
      id: formString(formData, "id"),
      rejectionReason: formString(formData, "rejectionReason"),
    });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Enter a rejection reason.",
      success: null,
    };
  }

  try {
    const refundNotification = await prisma.$transaction(async (tx) => {
      const lockedRefund = await tx.$queryRaw<Array<{ orderId: string }>>(
        Prisma.sql`SELECT \`orderId\` FROM \`Refund\` WHERE \`id\` = ${parsed.data.id} FOR UPDATE`,
      );
      const orderId = lockedRefund[0]?.orderId;
      if (!orderId) {
        throw new AdminActionError("Refund request not found.");
      }
      const lockedOrder = await tx.$queryRaw<Array<{ id: string }>>(
        Prisma.sql`SELECT \`id\` FROM \`Order\` WHERE \`id\` = ${orderId} FOR UPDATE`,
      );
      if (lockedOrder.length !== 1) {
        throw new AdminActionError("Order not found.");
      }

      const refund = await tx.refund.findUnique({
        where: { id: parsed.data.id },
        include: {
          requestedBy: {
            select: { id: true, name: true, email: true, role: true },
          },
          order: {
            select: {
              orderNumber: true,
              status: true,
              receiptNumber: true,
              customerName: true,
              customerEmail: true,
            },
          },
        },
      });
      if (!refund) {
        throw new AdminActionError("Refund request not found.");
      }
      const nextStatus = getRefundDecisionStatus(
        actor.role,
        actor.id,
        refund.requestedById,
        refund.status,
        "REJECT",
      );
      if (nextStatus !== "REJECTED") {
        throw new AdminActionError(
          refund.requestedById === actor.id
            ? "You cannot reject your own refund request."
            : "Only a different Super Admin can reject a pending request.",
        );
      }

      const updatedRefund = await tx.refund.updateMany({
        where: {
          id: refund.id,
          status: "PENDING_APPROVAL",
          requestedById: refund.requestedById,
        },
        data: {
          status: nextStatus,
          rejectionReason: parsed.data.rejectionReason,
        },
      });
      if (updatedRefund.count !== 1) {
        throw new AdminActionError(
          "This refund request has already been reviewed.",
        );
      }

      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "ORDER_REFUND_REJECTED",
        targetEntity: "Refund",
        targetId: refund.id,
        metadata: {
          orderId,
          amountKes: refund.amount.toString(),
          method: refund.method,
          reference: refund.reference,
          reasonCode: refund.reasonCode,
          requestedById: refund.requestedById,
          requestedByName: refund.requestedBy.name,
          requestedByRole: refund.requestedBy.role,
          requestedAt: refund.requestedAt.toISOString(),
          rejectedById: actor.id,
          rejectedByName: actor.name,
          rejectedByRole: actor.role,
          rejectionReason: parsed.data.rejectionReason,
          before: { status: "PENDING_APPROVAL" },
          after: {
            status: "REJECTED",
            rejectionReason: parsed.data.rejectionReason,
          },
        },
      });
      return {
        orderId,
        orderNumber: refund.order.orderNumber,
        status: refund.order.status,
        receiptNumber: refund.order.receiptNumber,
        amountKes: refund.amount.toFixed(2),
        method: refund.method,
        reference: refund.reference,
        reasonCode: refund.reasonCode,
        reason: refund.reason,
        requestedByName: refund.requestedBy.name,
        rejectionReason: parsed.data.rejectionReason,
        recipients: [
          { name: refund.requestedBy.name, email: refund.requestedBy.email },
          { name: refund.order.customerName, email: refund.order.customerEmail },
        ],
      };
    });
    await notifyRefundDecision({
      ...refundNotification,
      status: "REJECTED",
      receiptUrl: createPaymentReceiptEmailUrl(
        refundNotification.orderId,
        refundNotification.orderNumber,
        refundNotification.status,
        refundNotification.receiptNumber,
      ),
    });
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidateAdminViews();
  return { error: null, success: "Refund request rejected." };
}

const etimsNumberSchema = z.string().trim().min(1).max(191);

export async function recordEtimsInvoiceNumberAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("orders");
  if (!canRecordEtimsNumbers(actor.role)) {
    return {
      error: "eTIMS invoice numbers can only be recorded by L3 Finance or a Super Admin.",
      success: null,
    };
  }
  const parsed = z
    .object({ id: idSchema, invoiceNumber: etimsNumberSchema })
    .safeParse({
      id: formString(formData, "id"),
      invoiceNumber: formString(formData, "invoiceNumber"),
    });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Enter a valid eTIMS invoice number.",
      success: null,
    };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: parsed.data.id },
        select: {
          id: true,
          orderNumber: true,
          paidAt: true,
          etimsInvoiceNumber: true,
        },
      });
      if (!order || !order.paidAt) {
        throw new AdminActionError(
          "An eTIMS invoice number can only be recorded for a paid order.",
        );
      }
      const issuedAt = new Date();
      const updated = await tx.order.updateMany({
        where: { id: order.id, paidAt: { not: null } },
        data: {
          etimsInvoiceNumber: parsed.data.invoiceNumber,
          etimsIssuedAt: issuedAt,
          etimsIssuedById: actor.id,
        },
      });
      if (updated.count !== 1) {
        throw new AdminActionError("This order changed before it could be updated.");
      }
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "ORDER_ETIMS_INVOICE_RECORDED",
        targetEntity: "Order",
        targetId: order.id,
        metadata: {
          ...createEtimsAuditMetadata(
            "etimsInvoiceNumber",
            order.orderNumber,
            order.etimsInvoiceNumber,
            parsed.data.invoiceNumber,
          ),
          issuedById: actor.id,
          issuedAt: issuedAt.toISOString(),
        },
      });
    });
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidateAdminViews();
  return { error: null, success: "eTIMS invoice number recorded." };
}

export async function recordEtimsCreditNoteNumberAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("orders");
  if (!canRecordEtimsNumbers(actor.role)) {
    return {
      error: "eTIMS credit note numbers can only be recorded by L3 Finance or a Super Admin.",
      success: null,
    };
  }
  const parsed = z
    .object({
      id: idSchema,
      creditNoteNumber: etimsNumberSchema,
      reasonCode: z.enum(ETIMS_CREDIT_NOTE_REASON_CODES),
    })
    .safeParse({
      id: formString(formData, "id"),
      creditNoteNumber: formString(formData, "creditNoteNumber"),
      reasonCode: formString(formData, "reasonCode"),
    });
  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ??
        "Enter a valid eTIMS credit note number.",
      success: null,
    };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: parsed.data.id },
        select: {
          id: true,
          orderNumber: true,
          refundedTotal: true,
          etimsCreditNoteNumber: true,
        },
      });
      if (!order || !order.refundedTotal.gt(0)) {
        throw new AdminActionError(
          "An eTIMS credit note number can only be recorded for an order with an approved refund.",
        );
      }
      const updated = await tx.order.updateMany({
        where: { id: order.id, refundedTotal: { gt: 0 } },
        data: { etimsCreditNoteNumber: parsed.data.creditNoteNumber },
      });
      if (updated.count !== 1) {
        throw new AdminActionError("This order changed before it could be updated.");
      }
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "ORDER_ETIMS_CREDIT_NOTE_RECORDED",
        targetEntity: "Order",
        targetId: order.id,
        metadata: {
          ...createEtimsAuditMetadata(
            "etimsCreditNoteNumber",
            order.orderNumber,
            order.etimsCreditNoteNumber,
            parsed.data.creditNoteNumber,
          ),
          reasonCode: parsed.data.reasonCode,
          approvedRefundTotalKes: order.refundedTotal.toString(),
        },
      });
    });
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidateAdminViews();
  return { error: null, success: "eTIMS credit note number recorded." };
}
