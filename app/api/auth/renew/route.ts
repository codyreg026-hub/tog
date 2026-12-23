import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { rateLimitResponse } from "@/lib/rate-limit";
import {
  makeSessionLifetimeCookie,
  readSessionLifetime,
  SESSION_LIFETIME_SECONDS,
} from "@/lib/session-lifetime";

export const runtime = "nodejs";

const SESSION_COOKIE_NAME = "tog_session_token";
const secureCookies = process.env.NODE_ENV === "production";

export async function POST(request: Request) {
  const limited = rateLimitResponse(request, "auth-session-renewal", {
    limit: 12,
    windowMs: 60 * 60 * 1000,
  });
  if (limited) {
    return limited;
  }

  const requestHeaders = await headers();
  const currentUser = await getCurrentUser(requestHeaders);
  const sessionCookieValue = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!currentUser || !sessionCookieValue) {
    return NextResponse.json(
      { error: "An active sign-in is required to renew this session." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const lifetimeSeconds =
    readSessionLifetime(requestHeaders) ??
    currentUser.sessionLifetimeSeconds ??
    SESSION_LIFETIME_SECONDS.ONE_DAY;
  const response = NextResponse.json(
    { renewed: true },
    { headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set(SESSION_COOKIE_NAME, sessionCookieValue, {
    maxAge: lifetimeSeconds,
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookies,
  });
  response.headers.append(
    "Set-Cookie",
    makeSessionLifetimeCookie(lifetimeSeconds, secureCookies),
  );
  return response;
}
