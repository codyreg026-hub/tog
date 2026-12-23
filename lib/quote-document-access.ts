import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { hasMinRole, type UserRole } from "@/lib/roles";

const quoteDocumentPayloadSchema = z
  .object({
    quoteId: z.string().min(1).max(191),
    expiresAt: z.number().int().positive(),
  })
  .strict();

const QUOTE_DOCUMENT_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function signature(payload: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(payload).digest();
}

export function createQuoteDocumentAccessToken(
  quoteId: string,
  issuedAt = Date.now(),
): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET is required for quote document links.");
  }
  const parsed = quoteDocumentPayloadSchema.safeParse({
    quoteId,
    expiresAt: issuedAt + QUOTE_DOCUMENT_TOKEN_TTL_MS,
  });
  if (!parsed.success) {
    throw new Error("Quote document access details are invalid.");
  }

  const encodedPayload = Buffer.from(JSON.stringify(parsed.data)).toString(
    "base64url",
  );
  return `${encodedPayload}.${signature(encodedPayload, secret).toString("base64url")}`;
}

export function verifyQuoteDocumentAccessToken(
  token: string | null | undefined,
): string | null {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || !token || token.length > 512) {
    return null;
  }

  const [encodedPayload, encodedSignature, extra] = token.split(".");
  if (
    !encodedPayload ||
    !/^[A-Za-z0-9_-]+$/.test(encodedPayload) ||
    !encodedSignature ||
    !/^[A-Za-z0-9_-]+$/.test(encodedSignature) ||
    extra !== undefined
  ) {
    return null;
  }

  const suppliedSignature = Buffer.from(encodedSignature, "base64url");
  const expectedSignature = signature(encodedPayload, secret);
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

  const parsed = quoteDocumentPayloadSchema.safeParse(payload);
  if (!parsed.success || parsed.data.expiresAt <= Date.now()) {
    return null;
  }

  return parsed.data.quoteId;
}

export type QuoteDocumentViewer = {
  id: string;
  role: UserRole;
  isActive: boolean;
};

export function canAccessQuoteDocument({
  quoteId,
  customerId,
  status,
  viewer,
  tokenQuoteId,
}: {
  quoteId: string;
  customerId: string | null;
  status: string;
  viewer: QuoteDocumentViewer | null;
  tokenQuoteId: string | null;
}): boolean {
  if (
    viewer?.isActive === true &&
    hasMinRole(viewer.role, "SALES_AGENT")
  ) {
    return true;
  }

  if (!["SENT", "ACCEPTED", "EXPIRED", "CONVERTED"].includes(status)) {
    return false;
  }

  const isQuoteOwner =
    viewer?.isActive === true &&
    viewer.role === "CUSTOMER" &&
    customerId === viewer.id;
  return isQuoteOwner || tokenQuoteId === quoteId;
}

function getApplicationOrigin(): string {
  const configuredUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.BETTER_AUTH_URL?.trim();
  if (!configuredUrl) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("NEXT_PUBLIC_APP_URL is required for quote document links.");
    }
    return "http://localhost:3000";
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(configuredUrl);
  } catch {
    throw new Error("The configured application URL is invalid.");
  }
  const localHttp =
    process.env.NODE_ENV !== "production" &&
    parsedUrl.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(parsedUrl.hostname);
  if (
    (parsedUrl.protocol !== "https:" && !localHttp) ||
    parsedUrl.username ||
    parsedUrl.password
  ) {
    throw new Error("Quote document links require a trusted HTTPS application URL.");
  }
  return parsedUrl.origin;
}

export function createQuoteDocumentUrl(
  quoteNumber: string,
  quoteId: string,
  issuedAt?: number,
): string {
  const url = new URL(
    `/quotes/${encodeURIComponent(quoteNumber)}/document`,
    getApplicationOrigin(),
  );
  url.searchParams.set(
    "token",
    createQuoteDocumentAccessToken(quoteId, issuedAt),
  );
  return url.toString();
}
