import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { rateLimitResponse } from "../lib/rate-limit";

function setEnvironmentVariable(name: string, value: string | undefined): void {
  if (value === undefined) {
    Reflect.deleteProperty(process.env, name);
  } else {
    Reflect.set(process.env, name, value);
  }
}

async function getMpesaCallback() {
  if (!process.env.DATABASE_URL) {
    setEnvironmentVariable(
      "DATABASE_URL",
      "mysql://root:@localhost:3306/solar_test",
    );
  }
  const route = await import("../app/api/payments/mpesa/callback/route");
  return route.POST;
}

function requestWithIp(ip: string, url = "http://localhost/api/test"): Request {
  return new Request(url, { headers: { "x-real-ip": ip } });
}

test("rate limit responds with 429 and a matching Retry-After value", async () => {
  const request = requestWithIp(`198.51.100.${Math.floor(Math.random() * 200) + 1}`);
  const scope = `test-${randomUUID()}`;
  assert.equal(
    rateLimitResponse(request, scope, { limit: 1, windowMs: 60_000 }),
    null,
  );

  const limited = rateLimitResponse(request, scope, {
    limit: 1,
    windowMs: 60_000,
  });
  assert.ok(limited);
  assert.equal(limited.status, 429);
  const retryAfter = Number(limited.headers.get("Retry-After"));
  assert.ok(Number.isInteger(retryAfter) && retryAfter >= 1);
  const body: unknown = await limited.json();
  assert.deepEqual(body, {
    error: `Too many requests. Please retry in ${retryAfter} seconds.`,
  });
});

test("production callback fails closed when the shared secret is missing", async () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousSecret = process.env.MPESA_CALLBACK_SECRET;
  setEnvironmentVariable("NODE_ENV", "production");
  setEnvironmentVariable("MPESA_CALLBACK_SECRET", undefined);

  try {
    const mpesaCallback = await getMpesaCallback();
    const response = await mpesaCallback(
      requestWithIp(
        `203.0.113.${Math.floor(Math.random() * 200) + 1}`,
        "http://localhost/api/payments/mpesa/callback",
      ),
    );
    assert.equal(response.status, 503);
  } finally {
    setEnvironmentVariable("NODE_ENV", previousNodeEnv);
    setEnvironmentVariable("MPESA_CALLBACK_SECRET", previousSecret);
  }
});

test("production callback accepts the configured secret header after config validation", async () => {
  const values = {
    NODE_ENV: "production",
    DATABASE_URL: "mysql://callback_test:CallbackDb_9Jk5mQ2vR8xL4pT1wY6aN3cD7fH0sB@db.solar.co.ke:3306/solar_db",
    BETTER_AUTH_URL: "https://solar.co.ke",
    NEXT_PUBLIC_APP_URL: "https://solar.co.ke",
    BETTER_AUTH_SECRET: "authSecret_9Jk5mQ2vR8xL4pT1wY6aN3cD7fH0sB",
    MPESA_ENVIRONMENT: "production",
    MPESA_CONSUMER_KEY: "safaricom-issued-production-consumer-key",
    MPESA_CONSUMER_SECRET: "safaricom-issued-production-consumer-secret",
    MPESA_SHORTCODE: "123456",
    MPESA_PASSKEY: "safaricom-issued-production-passkey",
    MPESA_CALLBACK_URL: "https://solar.co.ke/api/payments/mpesa/callback",
    MPESA_CALLBACK_SECRET: "callbackSecret_4pT1wY6aN3cD7fH0sB9Jk5mQ2vR8xL",
  };
  const previous = Object.fromEntries(
    Object.keys(values).map((name) => [name, process.env[name]]),
  ) as Record<string, string | undefined>;

  for (const [name, value] of Object.entries(values)) {
    setEnvironmentVariable(name, value);
  }

  try {
    const mpesaCallback = await getMpesaCallback();
    const response = await mpesaCallback(
      new Request("https://solar.co.ke/api/payments/mpesa/callback", {
        method: "POST",
        headers: {
          "x-real-ip": `192.0.2.${Math.floor(Math.random() * 200) + 1}`,
          "x-mpesa-callback-secret": values.MPESA_CALLBACK_SECRET,
        },
        body: "not json",
      }),
    );
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
      error: "Callback body must be valid JSON.",
    });
  } finally {
    for (const [name, value] of Object.entries(previous)) {
      setEnvironmentVariable(name, value);
    }
  }
});

test("configured callback secret rejects unauthorized callers before parsing", async () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousSecret = process.env.MPESA_CALLBACK_SECRET;
  setEnvironmentVariable("NODE_ENV", "development");
  setEnvironmentVariable("MPESA_CALLBACK_SECRET", "test-callback-secret");

  try {
    const mpesaCallback = await getMpesaCallback();
    const response = await mpesaCallback(
      new Request("http://localhost/api/payments/mpesa/callback", {
        method: "POST",
        headers: {
          "x-real-ip": `192.0.2.${Math.floor(Math.random() * 200) + 1}`,
          "x-mpesa-callback-secret": "incorrect",
        },
        body: "not json",
      }),
    );
    assert.equal(response.status, 401);
  } finally {
    setEnvironmentVariable("NODE_ENV", previousNodeEnv);
    setEnvironmentVariable("MPESA_CALLBACK_SECRET", previousSecret);
  }
});

test("callback query secret is accepted for sandbox/provider callback testing", async () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousSecret = process.env.MPESA_CALLBACK_SECRET;
  setEnvironmentVariable("NODE_ENV", "development");
  setEnvironmentVariable("MPESA_CALLBACK_SECRET", "test-callback-secret");

  try {
    const mpesaCallback = await getMpesaCallback();
    const response = await mpesaCallback(
      requestWithIp(
        `192.0.2.${Math.floor(Math.random() * 200) + 1}`,
        "http://localhost/api/payments/mpesa/callback?callbackSecret=test-callback-secret",
      ),
    );
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
      error: "Callback body must be valid JSON.",
    });
  } finally {
    setEnvironmentVariable("NODE_ENV", previousNodeEnv);
    setEnvironmentVariable("MPESA_CALLBACK_SECRET", previousSecret);
  }
});
