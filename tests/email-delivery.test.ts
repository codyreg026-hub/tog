import assert from "node:assert/strict";
import test from "node:test";
import {
  createResendRequestBody,
  sendResendEmail,
} from "../lib/email-delivery";
import {
  renderBrandedEmail,
  type EmailTemplateSettings,
} from "../lib/email-template";

test("Resend request payload contains the configured sender and message fields", async () => {
  const message = {
    to: "customer@example.com",
    subject: "Order confirmed",
    html: "<p>Hello</p>",
    text: "Hello. Total: KES 12,500.00",
    replyTo: "support@example.com",
  };
  assert.deepEqual(
    createResendRequestBody("Olivian Group <orders@example.com>", message),
    {
      from: "Olivian Group <orders@example.com>",
      to: ["customer@example.com"],
      subject: "Order confirmed",
      html: "<p>Hello</p>",
      text: "Hello. Total: KES 12,500.00",
      reply_to: "support@example.com",
    },
  );

  let requestUrl = "";
  let requestBody: unknown;
  const result = await sendResendEmail("order_confirmed", message, {
    environment: {
      RESEND_API_KEY: "test-resend-key",
      EMAIL_FROM: "Olivian Group <orders@example.com>",
    },
    fetcher: async (input, init) => {
      requestUrl = String(input);
      requestBody = JSON.parse(String(init?.body)) as unknown;
      return new Response(null, { status: 200 });
    },
    logger: { info: () => undefined, warn: () => undefined },
  });

  assert.equal(result, "SENT");
  assert.equal(requestUrl, "https://api.resend.com/emails");
  assert.deepEqual(requestBody, {
    from: "Olivian Group <orders@example.com>",
    to: ["customer@example.com"],
    subject: "Order confirmed",
    html: "<p>Hello</p>",
    text: "Hello. Total: KES 12,500.00",
    reply_to: "support@example.com",
  });
});

test("missing Resend configuration skips delivery with a structured warning", async () => {
  let fetchCalled = false;
  const warnings: string[] = [];
  const result = await sendResendEmail(
    "password_reset",
    {
      to: "customer@example.com",
      subject: "Reset password",
      html: "<p>Use the secure link.</p>",
      text: "Use the secure link.",
    },
    {
      environment: { RESEND_API_KEY: "", EMAIL_FROM: "" },
      fetcher: async () => {
        fetchCalled = true;
        return new Response(null, { status: 200 });
      },
      logger: {
        info: () => undefined,
        warn: (message) => warnings.push(String(message)),
      },
    },
  );

  assert.equal(result, "SKIPPED");
  assert.equal(fetchCalled, false);
  assert.deepEqual(JSON.parse(warnings[0] ?? "{}"), {
    event: "transactional_notification",
    notification: "password_reset",
    channel: "email",
    result: "skipped",
    reason: "provider_not_configured",
    missingConfig: ["RESEND_API_KEY", "EMAIL_FROM"],
  });
});

test("email failures are returned rather than thrown into business workflows", async () => {
  const warnings: string[] = [];
  const result = await sendResendEmail(
    "order_delivered",
    {
      to: "customer@example.com",
      subject: "Order delivered",
      html: "<p>Delivery update</p>",
      text: "Delivery update",
    },
    {
      environment: {
        RESEND_API_KEY: "test-resend-key",
        EMAIL_FROM: "Olivian Group <orders@example.com>",
      },
      fetcher: async () => {
        throw new Error("provider unavailable");
      },
      logger: {
        info: () => undefined,
        warn: (message) => warnings.push(String(message)),
      },
    },
  );

  assert.equal(result, "FAILED");
  assert.deepEqual(JSON.parse(warnings[0] ?? "{}"), {
    event: "transactional_notification",
    notification: "order_delivered",
    channel: "email",
    result: "failed",
    error: "Error",
  });
});

test("anonymized placeholder addresses are skipped instead of sent", async () => {
  let fetchCalled = false;
  const warnings: string[] = [];
  const result = await sendResendEmail(
    "refund_approved",
    {
      to: "privacy-customer@anonymized.invalid",
      subject: "Refund approved",
      html: "<p>The decision was recorded.</p>",
      text: "The decision was recorded.",
    },
    {
      environment: {
        RESEND_API_KEY: "test-resend-key",
        EMAIL_FROM: "Olivian Group <orders@example.com>",
      },
      fetcher: async () => {
        fetchCalled = true;
        return new Response(null, { status: 200 });
      },
      logger: {
        info: () => undefined,
        warn: (message) => warnings.push(String(message)),
      },
    },
  );

  assert.equal(result, "SKIPPED");
  assert.equal(fetchCalled, false);
  assert.equal(
    JSON.parse(warnings[0] ?? "{}").reason,
    "invalid_message_or_recipient",
  );
});

test("branded template escapes dynamic values and formats its commercial footer once", () => {
  const settings: EmailTemplateSettings = {
    companyName: 'Olivian <Group & "Co">',
    brandColorHex: "#12804a",
    epraLicenseNumber: "EPRA: EPRA 12345",
    companyKraPin: "A001234567B",
    headOfficeAddress: "<b>Westlands</b>",
    supportPhone: "+254700000000",
    supportEmail: "support@example.com",
  };
  const rendered = renderBrandedEmail(settings, {
    greeting: "<script>alert('hello')</script>",
    summary: "Order <ORD-1> is ready & confirmed.",
    details: [
      { label: "Order reference", value: "<ORD-1>" },
      { label: "Total", value: "KES 12,500.00" },
    ],
    paragraphs: ["A customer supplied <b>HTML</b> string."],
    cta: {
      label: "View order",
      url: "https://shop.example.com/orders/ORD-1?x=1&y=2",
    },
  });

  assert.match(rendered.html, /Olivian &lt;Group &amp; &quot;Co&quot;&gt;/);
  assert.match(rendered.html, /&lt;script&gt;alert\(&#39;hello&#39;\)&lt;\/script&gt;/);
  assert.match(rendered.html, /Order &lt;ORD-1&gt; is ready &amp; confirmed/);
  assert.match(rendered.html, /A customer supplied &lt;b&gt;HTML&lt;\/b&gt;/);
  assert.match(rendered.html, /href="https:\/\/shop\.example\.com\/orders\/ORD-1\?x=1&amp;y=2"/);
  assert.doesNotMatch(rendered.html, /<script>|<b>Westlands<\/b>/);
  assert.match(rendered.html, /EPRA: 12345/);
  assert.doesNotMatch(rendered.html, /EPRA: EPRA/);
  assert.match(rendered.html, /Company KRA PIN: A001234567B/);
  assert.match(rendered.html, /Address: &lt;b&gt;Westlands&lt;\/b&gt;/);
  assert.match(rendered.html, /support@example\.com/);
  assert.match(rendered.html, /not a marketing email/i);
  assert.match(rendered.text, /Order reference: <ORD-1>/);
  assert.match(rendered.text, /View order: https:\/\/shop\.example\.com\/orders\/ORD-1\?x=1&y=2/);
  assert.match(rendered.text, /EPRA: 12345/);
  assert.doesNotMatch(rendered.text, /EPRA: EPRA/);
});

test("receipt email links are only generated for paid orders with a persisted receipt", async () => {
  const previous = {
    appUrl: process.env.NEXT_PUBLIC_APP_URL,
    authUrl: process.env.BETTER_AUTH_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    databaseUrl: process.env.DATABASE_URL,
    nodeEnv: process.env.NODE_ENV,
  };
  process.env.NEXT_PUBLIC_APP_URL = "https://shop.example.com";
  process.env.BETTER_AUTH_URL = "https://shop.example.com";
  process.env.BETTER_AUTH_SECRET = "receipt-email-test-secret";
  process.env.DATABASE_URL = "mysql://user:password@localhost:3306/solar_test";
  Reflect.set(process.env, "NODE_ENV", "production");

  try {
    const { createPaymentReceiptEmailUrl } =
      await import("../lib/notifications");
    assert.equal(
      createPaymentReceiptEmailUrl(
        "order-1",
        "ORD-100",
        "CANCELLED",
        "RCP-2026-ORD-100",
      ),
      null,
    );
    assert.equal(
      createPaymentReceiptEmailUrl("order-1", "ORD-100", "FAILED", null),
      null,
    );
    assert.equal(
      createPaymentReceiptEmailUrl("order-1", "ORD-100", "PAID", null),
      null,
    );
    const url = createPaymentReceiptEmailUrl(
      "order-1",
      "ORD-100",
      "DELIVERED",
      "RCP-2026-ORD-100",
    );
    assert.ok(url);
    assert.match(url, /^https:\/\/shop\.example\.com\/orders\/ORD-100\/receipt\?access=/);
  } finally {
    if (previous.appUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = previous.appUrl;
    if (previous.authUrl === undefined) delete process.env.BETTER_AUTH_URL;
    else process.env.BETTER_AUTH_URL = previous.authUrl;
    if (previous.secret === undefined) delete process.env.BETTER_AUTH_SECRET;
    else process.env.BETTER_AUTH_SECRET = previous.secret;
    if (previous.databaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous.databaseUrl;
    if (previous.nodeEnv === undefined) Reflect.deleteProperty(process.env, "NODE_ENV");
    else Reflect.set(process.env, "NODE_ENV", previous.nodeEnv);
  }
});
