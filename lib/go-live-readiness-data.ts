import "server-only";

import type { Prisma } from "@prisma/client";
import {
  evaluateGoLiveReadiness,
  isEmailDeliveryConfigured,
} from "@/lib/go-live-readiness";

type ReadinessClient = Pick<
  Prisma.TransactionClient,
  "adminAuditLog" | "siteSettings" | "user"
>;

export async function getGoLiveReadinessData(
  client: ReadinessClient,
  checkedAt = new Date(),
) {
  const [settings, activeSuperAdminCount, latestAudit] = await Promise.all([
    client.siteSettings.findUnique({
      where: { id: "default" },
      select: {
        companyName: true,
        salesPhone: true,
        supportPhone: true,
        supportEmail: true,
        mpesaPaybillOrTill: true,
        companyKraPin: true,
        epraLicenseNumber: true,
        vatEnabled: true,
        vatPricingMode: true,
        standardVatRateBps: true,
      },
    }),
    client.user.count({
      where: { role: "SUPER_ADMIN", isActive: true },
    }),
    client.adminAuditLog.findFirst({
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    }),
  ]);

  return evaluateGoLiveReadiness({
    settings,
    activeSuperAdminCount,
    latestAuditAt: latestAudit?.createdAt ?? null,
    emailDeliveryConfigured: isEmailDeliveryConfigured(
      process.env.RESEND_API_KEY,
      process.env.EMAIL_FROM,
    ),
    checkedAt,
  });
}
