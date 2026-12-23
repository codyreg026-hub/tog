import assert from "node:assert/strict";
import test from "node:test";
import { getSafeErrorDigest } from "../components/errors/error-utils";

test("safe error formatting exposes only a validated digest", () => {
  const error = Object.assign(
    new Error("SQL credentials and internal details must stay private"),
    { digest: "a1b2c3.test-4" },
  );

  assert.equal(getSafeErrorDigest(error), "a1b2c3.test-4");
  assert.equal(
    getSafeErrorDigest(
      Object.assign(new Error("do not expose this"), {
        digest: "SELECT * FROM secrets",
      }),
    ),
    null,
  );
  assert.equal(getSafeErrorDigest(new Error("do not expose this")), null);
  assert.equal(getSafeErrorDigest("internal error"), null);
});

test("site settings fall back to static defaults when loading fails", async () => {
  process.env.DATABASE_URL = "mysql://root:@localhost:3306/solar_test";
  const { DEFAULT_SITE_SETTINGS, getSiteSettingsOrDefault } = await import(
    "../lib/site-settings"
  );

  const settings = await getSiteSettingsOrDefault(async () => {
    throw new Error("database credentials must not be exposed");
  });

  assert.equal(settings, DEFAULT_SITE_SETTINGS);
  assert.equal(settings.mpesaPaybillOrTill, "");
  assert.equal(settings.mpesaPaymentInstructions, "");
  assert.equal(settings.cashPaymentInstructions, "");
});
