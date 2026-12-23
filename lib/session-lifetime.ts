import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_LIFETIME_SECONDS = {
  ONE_DAY: 60 * 60 * 24,
  THIRTY_DAYS: 60 * 60 * 24 * 30,
} as const;

const SESSION_LIFETIME_COOKIE = "tog_session_lifetime";

function signLifetime(lifetimeSeconds: number): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET must be configured for session cookies.");
  }
  return createHmac("sha256", secret)
    .update(`tog-session-lifetime:${lifetimeSeconds}`)
    .digest("hex");
}

export function makeSessionLifetimeCookie(
  lifetimeSeconds: number,
  secure: boolean,
): string {
  return `${SESSION_LIFETIME_COOKIE}=${lifetimeSeconds}.${signLifetime(
    lifetimeSeconds,
  )}; Max-Age=${lifetimeSeconds}; Path=/; HttpOnly; SameSite=Lax${
    secure ? "; Secure" : ""
  }`;
}

export function clearSessionLifetimeCookie(secure: boolean): string {
  return `${SESSION_LIFETIME_COOKIE}=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax${
    secure ? "; Secure" : ""
  }`;
}

export function readSessionLifetime(
  requestHeaders: Headers,
): number | null {
  const cookieHeader = requestHeaders.get("cookie");
  if (!cookieHeader) {
    return null;
  }
  const cookieValue = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_LIFETIME_COOKIE}=`))
    ?.slice(SESSION_LIFETIME_COOKIE.length + 1);
  const match = cookieValue?.match(/^(\d+)\.([a-f0-9]{64})$/);
  if (!match) {
    return null;
  }

  const lifetimeSeconds = Number(match[1]);
  if (
    lifetimeSeconds !== SESSION_LIFETIME_SECONDS.ONE_DAY &&
    lifetimeSeconds !== SESSION_LIFETIME_SECONDS.THIRTY_DAYS
  ) {
    return null;
  }

  const suppliedSignature = Buffer.from(match[2], "hex");
  const expectedSignature = Buffer.from(signLifetime(lifetimeSeconds), "hex");
  return suppliedSignature.length === expectedSignature.length &&
    timingSafeEqual(suppliedSignature, expectedSignature)
    ? lifetimeSeconds
    : null;
}
