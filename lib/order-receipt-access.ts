import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const receiptAccessPayloadSchema = z
  .object({
    orderId: z.string().min(1).max(191),
    expiresAt: z.number().int().positive(),
  })
  .strict();

const RECEIPT_ACCESS_TTL_MS = 15 * 60 * 1000;

function getSigningSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET is required to create receipt access links.");
  }
  return secret;
}

function sign(payload: string): Buffer {
  return createHmac("sha256", getSigningSecret()).update(payload).digest();
}

export function createOrderReceiptAccessToken(orderId: string): string {
  const encodedPayload = Buffer.from(
    JSON.stringify({
      orderId,
      expiresAt: Date.now() + RECEIPT_ACCESS_TTL_MS,
    }),
  ).toString("base64url");

  return `${encodedPayload}.${sign(encodedPayload).toString("base64url")}`;
}

export function verifyOrderReceiptAccessToken(
  token: string | null | undefined,
): string | null {
  if (!token || token.length > 512) {
    return null;
  }

  const [encodedPayload, encodedSignature, extra] = token.split(".");
  if (!encodedPayload || !encodedSignature || extra !== undefined) {
    return null;
  }

  const suppliedSignature = Buffer.from(encodedSignature, "base64url");
  const expectedSignature = sign(encodedPayload);
  if (
    suppliedSignature.length !== expectedSignature.length ||
    !timingSafeEqual(suppliedSignature, expectedSignature)
  ) {
    return null;
  }

  let payload: unknown;
  try {
    payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    );
  } catch {
    return null;
  }

  const parsed = receiptAccessPayloadSchema.safeParse(payload);
  if (!parsed.success || parsed.data.expiresAt <= Date.now()) {
    return null;
  }

  return parsed.data.orderId;
}
