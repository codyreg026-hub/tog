import "server-only";

import { NextResponse } from "next/server";

type RateLimitWindow = {
  count: number;
  resetAt: number;
};

type RateLimitStore = typeof globalThis & {
  togRateLimitWindows?: Map<string, RateLimitWindow>;
};

const globalStore = globalThis as RateLimitStore;
const windows =
  globalStore.togRateLimitWindows ??
  (globalStore.togRateLimitWindows = new Map<string, RateLimitWindow>());

function getClientKey(request: Request): string {
  const realIp = request.headers.get("x-real-ip");
  const forwardedFor = request.headers.get("x-forwarded-for");
  return realIp?.trim() || forwardedFor?.split(",")[0]?.trim() || "unknown";
}

export function rateLimitResponse(
  request: Request,
  scope: string,
  {
    limit,
    windowMs,
  }: {
    limit: number;
    windowMs: number;
  },
): NextResponse | null {
  const now = Date.now();
  const key = `${scope}:${getClientKey(request)}`;
  let window = windows.get(key);

  if (!window || window.resetAt <= now) {
    window = { count: 0, resetAt: now + windowMs };
    windows.set(key, window);
  }

  if (window.count >= limit) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((window.resetAt - now) / 1000),
    );
    return NextResponse.json(
      {
        error: `Too many requests. Please retry in ${retryAfterSeconds} seconds.`,
      },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(retryAfterSeconds),
        },
      },
    );
  }

  window.count += 1;
  if (windows.size > 10_000) {
    for (const [entryKey, entry] of windows) {
      if (entry.resetAt <= now) {
        windows.delete(entryKey);
      }
    }
    while (windows.size > 10_000) {
      const oldestKey = windows.keys().next().value;
      if (oldestKey === undefined) {
        break;
      }
      windows.delete(oldestKey);
    }
  }

  return null;
}
