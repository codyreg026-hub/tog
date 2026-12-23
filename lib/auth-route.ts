import "server-only";

import { toNextJsHandler } from "better-auth/next-js";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  createPrivacyConsentFields,
  privacyAcknowledgementSchema,
} from "@/lib/customer-privacy";
import {
  clearSessionLifetimeCookie,
  makeSessionLifetimeCookie,
  SESSION_LIFETIME_SECONDS,
} from "@/lib/session-lifetime";
import { rateLimitResponse } from "@/lib/rate-limit";
import { prisma } from "@/lib/prisma";
import { assertProductionConfiguration } from "@/lib/production-config";

const authHandlers = toNextJsHandler(auth);
const authResultSchema = z
  .object({ token: z.string().nullable().optional() })
  .passthrough();
const loginBodySchema = z
  .object({ rememberMe: z.boolean().optional() })
  .passthrough();
const registrationBodySchema = z
  .object({
    email: z.string().trim().email().max(191).transform((email) => email.toLowerCase()),
    privacyConsent: privacyAcknowledgementSchema,
  })
  .passthrough();
const SESSION_COOKIE_NAME = "tog_session_token";
const secureCookies = process.env.NODE_ENV === "production";

type AuthOperation = "login" | "register";

async function createAuthRequest(
  request: Request,
  targetPath: string,
  bodyOverride?: string,
): Promise<Request> {
  const headers = new Headers(request.headers);
  headers.delete("content-length");
  headers.delete("host");
  const authBaseUrl = process.env.BETTER_AUTH_URL ?? request.url;
  return new Request(new URL(targetPath, authBaseUrl), {
    method: "POST",
    headers,
    body: bodyOverride ?? (await request.clone().text()),
  });
}

function withSessionCookies(
  response: Response,
  lifetimeSeconds: number,
): Response {
  const headers = new Headers(response.headers);
  const setCookies = response.headers.getSetCookie();
  headers.delete("set-cookie");

  for (const cookie of setCookies) {
    if (!cookie.startsWith(`${SESSION_COOKIE_NAME}=`)) {
      headers.append("set-cookie", cookie);
      continue;
    }

    const [cookiePair] = cookie.split(";", 1);
    headers.append(
      "set-cookie",
      [
        cookiePair,
        `Max-Age=${lifetimeSeconds}`,
        "Path=/",
        "HttpOnly",
        "SameSite=Lax",
        ...(secureCookies ? ["Secure"] : []),
      ].join("; "),
    );
  }

  headers.append(
    "set-cookie",
    makeSessionLifetimeCookie(lifetimeSeconds, secureCookies),
  );
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function readKeepSignedIn(request: Request): Promise<boolean> {
  let payload: unknown;
  try {
    payload = await request.clone().json();
  } catch (error: unknown) {
    if (error instanceof SyntaxError) {
      return true;
    }
    throw error;
  }
  const parsed = loginBodySchema.safeParse(payload);
  return parsed.success ? parsed.data.rememberMe !== false : true;
}

export async function handleAuthOperation(
  request: Request,
  operation: AuthOperation,
  backendPath: string,
): Promise<Response> {
  assertProductionConfiguration();
  const limited = rateLimitResponse(
    request,
    operation === "login" ? "auth-login" : "auth-register",
    operation === "login"
      ? { limit: 8, windowMs: 15 * 60 * 1000 }
      : { limit: 5, windowMs: 60 * 60 * 1000 },
  );
  if (limited) {
    return limited;
  }

  const keepSignedIn =
    operation === "login" ? await readKeepSignedIn(request) : true;
  let registrationEmail: string | null = null;
  let registrationBody: string | undefined;
  if (operation === "register") {
    let payload: unknown;
    try {
      payload = await request.clone().json();
    } catch (error: unknown) {
      if (error instanceof SyntaxError) {
        return Response.json({ message: "Request body must be valid JSON." }, { status: 400 });
      }
      throw error;
    }
    const parsedRegistration = registrationBodySchema.safeParse(payload);
    if (!parsedRegistration.success) {
      return Response.json(
        {
          message:
            parsedRegistration.error.issues[0]?.message ??
            "Accept the privacy notice to create an account.",
        },
        { status: 400 },
      );
    }
    registrationEmail = parsedRegistration.data.email;
    registrationBody = JSON.stringify(
      Object.fromEntries(
        Object.entries(parsedRegistration.data).filter(
          ([key]) => key !== "privacyConsent",
        ),
      ),
    );
  }
  const lifetimeSeconds = keepSignedIn
    ? SESSION_LIFETIME_SECONDS.THIRTY_DAYS
    : SESSION_LIFETIME_SECONDS.ONE_DAY;
  const authRequest =
    operation === "register" ||
    new URL(request.url).pathname !== backendPath
      ? await createAuthRequest(request, backendPath, registrationBody)
      : request;
  const response = await authHandlers.POST(authRequest);
  if (!response.ok) {
    return response;
  }

  if (registrationEmail) {
    const consent = await prisma.user.updateMany({
      where: { email: registrationEmail, role: "CUSTOMER" },
      data: createPrivacyConsentFields(),
    });
    if (consent.count !== 1) {
      throw new Error("The new account's privacy consent could not be recorded.");
    }
  }

  const payload: unknown = await response.clone().json();
  const parsed = authResultSchema.safeParse(payload);
  const token = parsed.success ? parsed.data.token : null;
  if (!token) {
    return response;
  }

  const expiresAt = new Date(Date.now() + lifetimeSeconds * 1000);
  const sessionUpdate = await prisma.session.updateMany({
    where: { token },
    data: { expiresAt },
  });
  if (sessionUpdate.count !== 1) {
    throw new Error("The new authentication session could not be persisted.");
  }

  return withSessionCookies(response, lifetimeSeconds);
}

export async function handleBetterAuthPost(request: Request): Promise<Response> {
  assertProductionConfiguration();
  const pathname = new URL(request.url).pathname;
  if (pathname.endsWith("/sign-in/email")) {
    return handleAuthOperation(request, "login", pathname);
  }
  if (pathname.endsWith("/sign-up/email")) {
    return handleAuthOperation(request, "register", pathname);
  }

  const response = await authHandlers.POST(request);
  if (pathname.endsWith("/sign-out") && response.ok) {
    const headers = new Headers(response.headers);
    headers.delete("set-cookie");
    for (const cookie of response.headers.getSetCookie()) {
      headers.append("set-cookie", cookie);
    }
    headers.append(
      "set-cookie",
      clearSessionLifetimeCookie(secureCookies),
    );
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
  return response;
}
