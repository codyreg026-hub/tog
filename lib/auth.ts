import "server-only";

import { headers } from "next/headers";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "@/lib/prisma";
import {
  readSessionLifetime,
  SESSION_LIFETIME_SECONDS,
} from "@/lib/session-lifetime";

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "mysql",
  }),
  baseURL: process.env.BETTER_AUTH_URL,
  trustedOrigins: process.env.BETTER_AUTH_URL
    ? [process.env.BETTER_AUTH_URL]
    : undefined,
  secret: process.env.BETTER_AUTH_SECRET,
  emailAndPassword: {
    enabled: true,
  },
  session: {
    expiresIn: SESSION_LIFETIME_SECONDS.THIRTY_DAYS,
    disableSessionRefresh: true,
  },
  advanced: {
    cookies: {
      session_token: {
        name: "tog_session_token",
        attributes: {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
        },
      },
    },
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    },
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "CUSTOMER",
        input: false,
      },
      isActive: {
        type: "boolean",
        required: false,
        defaultValue: true,
        input: false,
      },
      phone: {
        type: "string",
        required: true,
        input: true,
      },
    },
  },
});

export async function getCurrentUser(requestHeaders?: Headers) {
  const resolvedHeaders = requestHeaders ?? (await headers());
  const authSession = await auth.api.getSession({
    headers: resolvedHeaders,
    query: { disableCookieCache: true, disableRefresh: true },
  });
  if (!authSession) {
    return null;
  }

  const [user, persistedSession] = await Promise.all([
    prisma.user.findUnique({
      where: { id: authSession.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
      },
    }),
    prisma.session.findUnique({
      where: { token: authSession.session.token },
      select: {
        token: true,
        userId: true,
        createdAt: true,
        expiresAt: true,
      },
    }),
  ]);
  const now = new Date();
  if (
    !user ||
    !user.isActive ||
    !persistedSession ||
    persistedSession.userId !== user.id ||
    persistedSession.expiresAt <= now
  ) {
    return null;
  }

  const inferredLifetime =
    persistedSession.expiresAt.getTime() - persistedSession.createdAt.getTime() >
    2 * SESSION_LIFETIME_SECONDS.ONE_DAY * 1000
      ? SESSION_LIFETIME_SECONDS.THIRTY_DAYS
      : SESSION_LIFETIME_SECONDS.ONE_DAY;
  const lifetimeSeconds =
    readSessionLifetime(resolvedHeaders) ?? inferredLifetime;
  const renewalThresholdMs = (lifetimeSeconds * 1000) / 2;
  let expiresAt = persistedSession.expiresAt;
  let sessionRenewed = false;

  if (expiresAt.getTime() - now.getTime() <= renewalThresholdMs) {
    const renewedExpiresAt = new Date(now.getTime() + lifetimeSeconds * 1000);
    const renewal = await prisma.session.updateMany({
      where: {
        token: persistedSession.token,
        userId: user.id,
        expiresAt: { gt: now, lte: new Date(now.getTime() + renewalThresholdMs) },
      },
      data: { expiresAt: renewedExpiresAt },
    });
    if (renewal.count === 1) {
      expiresAt = renewedExpiresAt;
      sessionRenewed = true;
    } else {
      const currentSession = await prisma.session.findUnique({
        where: { token: persistedSession.token },
        select: { expiresAt: true, userId: true },
      });
      if (
        !currentSession ||
        currentSession.userId !== user.id ||
        currentSession.expiresAt <= now
      ) {
        return null;
      }
      expiresAt = currentSession.expiresAt;
    }
  }

  return {
    user,
    session: { ...authSession.session, expiresAt },
    sessionRenewed,
    sessionLifetimeSeconds: lifetimeSeconds,
  };
}
