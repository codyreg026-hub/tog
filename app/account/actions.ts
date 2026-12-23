"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit";
import { auth } from "@/lib/auth";
import {
  deleteCloudinaryInspectionPhotos,
  parseStoredCloudinaryPhotoUrls,
} from "@/lib/cloudinary-images";
import {
  anonymizeCustomerAuditMetadata,
  anonymizedOrderFields,
  anonymizedQuoteFields,
  anonymizedSurveyFields,
  anonymizedUserFields,
} from "@/lib/customer-data-rights";
import { createAnonymizedEmail } from "@/lib/customer-privacy";
import { kenyanPhoneSchema } from "@/lib/mpesa";
import { prisma } from "@/lib/prisma";
import { requireRoleLevel, RoleAuthorizationError } from "@/lib/rbac";

export type AccountActionState = {
  error: string | null;
  success: string | null;
};

const profileSchema = z.object({
  name: z.string().trim().min(2, "Enter a name with at least 2 characters.").max(191),
  phone: kenyanPhoneSchema,
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(8).max(128),
    confirmPassword: z.string().min(8).max(128),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    message: "The new passwords do not match.",
    path: ["confirmPassword"],
  });

class CustomerPrivacyActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CustomerPrivacyActionError";
  }
}

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

async function getCustomerActor(): Promise<
  { actor: Awaited<ReturnType<typeof requireRoleLevel>>; error: null } |
  { actor: null; error: string }
> {
  try {
    const actor = await requireRoleLevel("CUSTOMER");
    if (actor.role !== "CUSTOMER") {
      return {
        actor: null,
        error: "Staff account details must be changed by a Super Admin.",
      };
    }
    return { actor, error: null };
  } catch (error: unknown) {
    if (error instanceof RoleAuthorizationError) {
      return {
        actor: null,
        error: "Your session is no longer active. Sign in and try again.",
      };
    }
    console.error("Could not verify account access for a self-service change.");
    return {
      actor: null,
      error: "Account access could not be verified. Please try again.",
    };
  }
}

export async function updateOwnProfileAction(
  _previousState: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const access = await getCustomerActor();
  if (!access.actor) {
    return { error: access.error, success: null };
  }

  const parsed = profileSchema.safeParse({
    name: formString(formData, "name"),
    phone: formString(formData, "phone"),
  });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check your profile details.",
      success: null,
    };
  }

  try {
    const result = await prisma.user.updateMany({
      where: {
        id: access.actor.id,
        role: "CUSTOMER",
        isActive: true,
      },
      data: {
        name: parsed.data.name,
        phone: parsed.data.phone,
      },
    });
    if (result.count !== 1) {
      return {
        error: "Your account could not be updated. Refresh and try again.",
        success: null,
      };
    }
    revalidatePath("/account");
    revalidatePath("/dashboard/customer");
    return { error: null, success: "Your profile has been updated." };
  } catch {
    console.error("Could not update the signed-in customer profile.");
    return {
      error: "Your profile could not be updated. Please try again.",
      success: null,
    };
  }
}

export async function changeOwnPasswordAction(
  _previousState: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const access = await getCustomerActor();
  if (!access.actor) {
    return { error: access.error, success: null };
  }

  const parsed = passwordSchema.safeParse({
    currentPassword: formString(formData, "currentPassword"),
    newPassword: formString(formData, "newPassword"),
    confirmPassword: formString(formData, "confirmPassword"),
  });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check the password fields.",
      success: null,
    };
  }

  try {
    await auth.api.changePassword({
      body: {
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
        revokeOtherSessions: true,
      },
      headers: await headers(),
    });
    revalidatePath("/account");
    return { error: null, success: "Your password has been changed." };
  } catch {
    console.error("Could not change the signed-in customer's password.");
    return {
      error: "Password change was not completed. Check your current password and try again.",
      success: null,
    };
  }
}

export async function anonymizeOwnAccountAction(
  _previousState: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const access = await getCustomerActor();
  if (!access.actor) {
    return { error: access.error, success: null };
  }
  const parsed = z
    .object({ confirmAnonymization: z.literal("true") })
    .safeParse({
      confirmAnonymization: formData.get("confirmAnonymization"),
    });
  if (!parsed.success) {
    return {
      error: "Confirm the anonymization request before continuing.",
      success: null,
    };
  }

  try {
    const linkedSurveys = await prisma.siteSurveyBooking.findMany({
      where: { customerId: access.actor.id },
      select: { inspectionPhotoUrls: true },
    });
    const inspectionPhotoUrls = linkedSurveys.flatMap((survey) =>
      parseStoredCloudinaryPhotoUrls(survey.inspectionPhotoUrls),
    );
    await deleteCloudinaryInspectionPhotos(inspectionPhotoUrls);

    await prisma.$transaction(async (tx) => {
      const lockedUser = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT \`id\` FROM \`User\`
        WHERE \`id\` = ${access.actor.id}
          AND \`role\` = 'CUSTOMER'
          AND \`isActive\` = 1
        FOR UPDATE
      `;
      if (lockedUser.length !== 1) {
        throw new CustomerPrivacyActionError(
          "Your account is no longer eligible for anonymization.",
        );
      }
      const currentUser = await tx.user.findUnique({
        where: { id: access.actor.id },
        select: { email: true },
      });
      if (!currentUser) {
        throw new CustomerPrivacyActionError("Your account could not be found.");
      }

      const [orders, surveys, quotes] = await Promise.all([
        tx.order.findMany({
          where: { customerId: access.actor.id },
          select: { id: true },
        }),
        tx.siteSurveyBooking.findMany({
          where: { customerId: access.actor.id },
          select: { id: true },
        }),
        tx.quote.findMany({
          where: { customerId: access.actor.id },
          select: { id: true, itemsJson: true },
        }),
      ]);
      const orderIds = orders.map((order) => order.id);
      const [refunds, installations] = await Promise.all([
        tx.refund.findMany({
          where: { orderId: { in: orderIds } },
          select: { id: true },
        }),
        tx.orderInstallation.findMany({
          where: { orderId: { in: orderIds } },
          select: { id: true },
        }),
      ]);
      const anonymousEmail = createAnonymizedEmail(randomUUID());
      await tx.order.updateMany({
        where: { customerId: access.actor.id },
        data: anonymizedOrderFields(anonymousEmail),
      });
      if (orders.length > 0) {
        await tx.orderItem.updateMany({
          where: { orderId: { in: orderIds }, itemType: "SERVICE" },
          data: { serviceDescription: "Service details removed" },
        });
        await tx.refund.updateMany({
          where: { orderId: { in: orderIds } },
          data: {
            reason: "Details removed at customer anonymization request.",
            rejectionReason: "Details removed at customer anonymization request.",
          },
        });
        await tx.orderInstallation.updateMany({
          where: { orderId: { in: orderIds } },
          data: { warrantyNotes: null, handoverNotes: null },
        });
      }

      await tx.siteSurveyBooking.updateMany({
        where: { customerId: access.actor.id },
        data: anonymizedSurveyFields(anonymousEmail),
      });

      for (const quote of quotes) {
        await tx.quote.update({
          where: { id: quote.id },
          data: anonymizedQuoteFields(quote.itemsJson),
        });
      }

      const auditTargetFilters = [
        { targetEntity: "User", targetId: access.actor.id },
        ...(orderIds.length > 0
          ? [{ targetEntity: "Order", targetId: { in: orderIds } }]
          : []),
        ...(surveys.length > 0
          ? [{
              targetEntity: "SiteSurveyBooking",
              targetId: { in: surveys.map((survey) => survey.id) },
            }]
          : []),
        ...(quotes.length > 0
          ? [{ targetEntity: "Quote", targetId: { in: quotes.map((quote) => quote.id) } }]
          : []),
        ...(refunds.length > 0
          ? [{ targetEntity: "Refund", targetId: { in: refunds.map((refund) => refund.id) } }]
          : []),
        ...(installations.length > 0
          ? [{
              targetEntity: "OrderInstallation",
              targetId: { in: installations.map((installation) => installation.id) },
            }]
          : []),
      ];
      const auditLogs = await tx.adminAuditLog.findMany({
        where: { OR: auditTargetFilters },
        select: { id: true, metadata: true },
      });
      for (const log of auditLogs) {
        if (log.metadata !== null) {
          await tx.adminAuditLog.update({
            where: { id: log.id },
            data: {
              metadata: anonymizeCustomerAuditMetadata(log.metadata),
            },
          });
        }
      }

      await tx.account.deleteMany({ where: { userId: access.actor.id } });
      await tx.session.deleteMany({ where: { userId: access.actor.id } });
      await tx.verification.deleteMany({
        where: {
          OR: [
            {
              identifier: { startsWith: "customer-password-reset:" },
              value: access.actor.id,
            },
            { identifier: currentUser.email },
          ],
        },
      });
      await tx.user.update({
        where: { id: access.actor.id },
        data: anonymizedUserFields(anonymousEmail),
      });
      await writeAuditLog(tx, {
        actorId: access.actor.id,
        actorRole: "CUSTOMER",
        action: "CUSTOMER_DATA_ANONYMIZED",
        targetEntity: "User",
        targetId: access.actor.id,
        metadata: {
          anonymizedOrderCount: orders.length,
          anonymizedSurveyCount: surveys.length,
          anonymizedQuoteCount: quotes.length,
          financialAmountsAndAuditRecordsPreserved: true,
        },
      });
    });
  } catch (error: unknown) {
    if (error instanceof CustomerPrivacyActionError) {
      return { error: error.message, success: null };
    }
    console.error("Could not anonymize the signed-in customer account.", error);
    return {
      error: "Your account could not be anonymized. Please contact support.",
      success: null,
    };
  }

  revalidatePath("/account");
  revalidatePath("/dashboard/customer");
  redirect("/login?privacy=anonymized");
}
