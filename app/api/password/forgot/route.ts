import { createHash, randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit";
import { sendCustomerPasswordResetEmail } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { isEligibleCustomerPasswordReset } from "@/lib/password-reset-policy";
import { rateLimitResponse } from "@/lib/rate-limit";
import type { UserRole } from "@/lib/roles";

export const runtime = "nodejs";

const RESET_TOKEN_PREFIX = "customer-password-reset:";
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;
const requestSchema = z
  .object({
    email: z.string().trim().email().max(191).transform((email) => email.toLowerCase()),
  })
  .strict();

const genericSuccess = {
  message:
    "If an active customer account matches that email, password reset instructions will be sent.",
};

function resetUrl(token: string): string | null {
  const configuredOrigin =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.BETTER_AUTH_URL?.trim();
  const origin =
    configuredOrigin ||
    (process.env.NODE_ENV === "production" ? null : "http://localhost:3000");
  if (!origin) {
    return null;
  }

  try {
    const url = new URL("/reset-password", origin);
    url.searchParams.set("token", token);
    return url.toString();
  } catch {
    return null;
  }
}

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
  const limited = rateLimitResponse(request, "customer-password-reset-request", {
    limit: 5,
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

  const parsed = requestSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a valid email address." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const user = await prisma.user.findUnique({
      where: { email: parsed.data.email },
      select: { id: true, name: true, email: true, role: true, isActive: true },
    });
    if (!user) {
      return NextResponse.json(genericSuccess, {
        headers: { "Cache-Control": "no-store" },
      });
    }

    const issueResult = await prisma.$transaction(async (tx) => {
      const currentUser = await tx.user.findUnique({
        where: { id: user.id },
        select: { id: true, name: true, email: true, role: true, isActive: true },
      });
      if (!currentUser || !isEligibleCustomerPasswordReset(currentUser)) {
        if (currentUser) {
          await auditBlockedSelfReset(tx, currentUser);
        }
        return null;
      }

      const token = randomBytes(32).toString("base64url");
      const tokenHash = createHash("sha256").update(token).digest("hex");
      const identifier = `${RESET_TOKEN_PREFIX}${tokenHash}`;
      await tx.verification.deleteMany({
        where: {
          identifier: { startsWith: RESET_TOKEN_PREFIX },
          value: currentUser.id,
        },
      });
      await tx.verification.create({
        data: {
          identifier,
          value: currentUser.id,
          expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
        },
      });
      return { ...currentUser, token };
    });

    if (issueResult) {
      const link = resetUrl(issueResult.token);
      if (!link) {
        console.error("Password reset email skipped because the public app URL is not configured.");
      } else {
        try {
          await sendCustomerPasswordResetEmail({
            email: issueResult.email,
            name: issueResult.name,
            resetUrl: link,
          });
        } catch (error: unknown) {
          console.error("Customer password reset notification could not be sent.", {
            errorName: error instanceof Error ? error.name : "UnknownError",
          });
        }
      }
    }

    return NextResponse.json(genericSuccess, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error: unknown) {
    console.error("Customer password reset request could not be completed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return NextResponse.json(
      { error: "Password reset is temporarily unavailable. Please try again later." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
