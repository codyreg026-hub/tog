import { createHash } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { writeAuditLog } from "@/lib/audit";
import { isEligibleCustomerPasswordReset } from "@/lib/password-reset-policy";
import { prisma } from "@/lib/prisma";
import { rateLimitResponse } from "@/lib/rate-limit";
import type { UserRole } from "@/lib/roles";

export const runtime = "nodejs";

const RESET_TOKEN_PREFIX = "customer-password-reset:";
const resetSchema = z
  .object({
    token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    newPassword: z.string().min(8).max(128),
    confirmPassword: z.string().min(8).max(128),
  })
  .strict()
  .refine((value) => value.newPassword === value.confirmPassword, {
    message: "The passwords do not match.",
    path: ["confirmPassword"],
  });

const invalidTokenResponse = {
  error: "This password reset link is invalid or has expired.",
};

async function auditBlockedSelfReset(
  tx: Prisma.TransactionClient,
  user: { id: string; role: UserRole; isActive: boolean },
): Promise<void> {
  try {
    await writeAuditLog(tx, {
      actorId: user.id,
      actorRole: user.role,
      action: "STAFF_SELF_RESET_BLOCKED",
      targetEntity: "User",
      targetId: user.id,
      metadata: {
        reason: user.isActive ? "staff_self_service_not_allowed" : "inactive_account",
      },
    });
  } catch (error: unknown) {
    console.error("Could not record a blocked self-service password reset.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
  }
}

export async function POST(request: Request) {
  const limited = rateLimitResponse(request, "customer-password-reset-redeem", {
    limit: 10,
    windowMs: 15 * 60 * 1000,
  });
  if (limited) {
    return limited;
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const parsed = resetSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Check your password details." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const identifier = `${RESET_TOKEN_PREFIX}${createHash("sha256")
    .update(parsed.data.token)
    .digest("hex")}`;

  try {
    const tokenRecord = await prisma.verification.findFirst({
      where: { identifier, expiresAt: { gt: new Date() } },
      select: { id: true, value: true },
    });
    if (!tokenRecord) {
      return NextResponse.json(invalidTokenResponse, {
        status: 400,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const initialUser = await prisma.user.findUnique({
      where: { id: tokenRecord.value },
      select: { id: true, role: true, isActive: true },
    });
    if (!initialUser) {
      return NextResponse.json(invalidTokenResponse, {
        status: 400,
        headers: { "Cache-Control": "no-store" },
      });
    }
    if (!isEligibleCustomerPasswordReset(initialUser)) {
      await prisma.$transaction(async (tx) => {
        await tx.verification.deleteMany({ where: { id: tokenRecord.id } });
        await auditBlockedSelfReset(tx, initialUser);
      });
      return NextResponse.json(invalidTokenResponse, {
        status: 400,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const passwordHash = await hashPassword(parsed.data.newPassword);
    const result = await prisma.$transaction(async (tx) => {
      const currentToken = await tx.verification.findFirst({
        where: {
          id: tokenRecord.id,
          identifier,
          value: initialUser.id,
          expiresAt: { gt: new Date() },
        },
        select: { id: true },
      });
      if (!currentToken) {
        return "INVALID" as const;
      }

      const currentUser = await tx.user.findUnique({
        where: { id: initialUser.id },
        select: { id: true, role: true, isActive: true },
      });
      if (!currentUser) {
        await tx.verification.deleteMany({ where: { id: currentToken.id } });
        return "BLOCKED" as const;
      }
      if (!isEligibleCustomerPasswordReset(currentUser)) {
        await tx.verification.deleteMany({ where: { id: currentToken.id } });
        await auditBlockedSelfReset(tx, currentUser);
        return "BLOCKED" as const;
      }

      const consumed = await tx.verification.deleteMany({
        where: {
          id: currentToken.id,
          identifier,
          value: currentUser.id,
          expiresAt: { gt: new Date() },
        },
      });
      if (consumed.count !== 1) {
        return "INVALID" as const;
      }

      const updatedAccount = await tx.account.updateMany({
        where: {
          userId: currentUser.id,
          accountId: currentUser.id,
          providerId: "credential",
        },
        data: { password: passwordHash },
      });
      if (updatedAccount.count !== 1) {
        return "INVALID" as const;
      }

      await tx.session.deleteMany({ where: { userId: currentUser.id } });
      await tx.verification.deleteMany({
        where: {
          identifier: { startsWith: RESET_TOKEN_PREFIX },
          value: currentUser.id,
        },
      });
      return "RESET" as const;
    });

    if (result !== "RESET") {
      return NextResponse.json(invalidTokenResponse, {
        status: 400,
        headers: { "Cache-Control": "no-store" },
      });
    }

    return NextResponse.json(
      { message: "Your password has been updated. Sign in with your new password." },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    console.error("Customer password reset could not be completed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return NextResponse.json(
      { error: "Password reset is temporarily unavailable. Please try again later." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
