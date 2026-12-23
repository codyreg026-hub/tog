import assert from "node:assert/strict";
import test from "node:test";
import { productionConfigurationIssues } from "../lib/production-config";

const validProductionEnvironment = {
  NODE_ENV: "production",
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
  DATABASE_URL: "mysql://tog_app:DatabasePass_9341@db.solar.co.ke:3306/solar_db",
};

test("valid production configuration passes without exposing credential values", () => {
  assert.deepEqual(productionConfigurationIssues(validProductionEnvironment), []);
});

test("production rejects missing, placeholder, weak, or sandbox configuration", () => {
  const issues = productionConfigurationIssues({
    ...validProductionEnvironment,
    BETTER_AUTH_SECRET: "change-me",
    MPESA_CALLBACK_SECRET: "test",
    MPESA_ENVIRONMENT: "sandbox",
    MPESA_CALLBACK_URL: "http://localhost:3000/api/payments/mpesa/callback",
    DATABASE_URL: "mysql://root:@localhost:3306/solar_db",
  });

  assert.ok(issues.some((issue) => issue.includes("BETTER_AUTH_SECRET")));
  assert.ok(issues.some((issue) => issue.includes("MPESA_CALLBACK_SECRET")));
  assert.ok(issues.some((issue) => issue.includes("MPESA_ENVIRONMENT")));
  assert.ok(issues.some((issue) => issue.includes("MPESA_CALLBACK_URL")));
  assert.ok(issues.some((issue) => issue.includes("DATABASE_URL")));
  assert.equal(
    issues.some((issue) => issue.includes("callbackSecret_4pT1wY6aN3cD7fH0sB9Jk5mQ2vR8xL")),
    false,
  );
});

test("production requires matching public HTTPS app origins and callback secrets", () => {
  const issues = productionConfigurationIssues({
    ...validProductionEnvironment,
    NEXT_PUBLIC_APP_URL: "https://other.co.ke",
    MPESA_CALLBACK_URL:
      "https://solar.co.ke/api/payments/mpesa/callback?callbackSecret=wrong",
  });

  assert.ok(issues.some((issue) => issue.includes("must match")));
  assert.ok(issues.some((issue) => issue.includes("callbackSecret")));
});

test("production rejects example database credentials and the Daraja sandbox shortcode", () => {
  const issues = productionConfigurationIssues({
    ...validProductionEnvironment,
    MPESA_SHORTCODE: "174379",
    DATABASE_URL: "mysql://DB_USER:DB_PASSWORD@localhost:3306/solar_db",
  });

  assert.ok(issues.some((issue) => issue.includes("MPESA_SHORTCODE")));
  assert.ok(issues.some((issue) => issue.includes("DATABASE_URL")));
});

test("non-production configuration remains flexible for local sandbox work", () => {
  assert.deepEqual(
    productionConfigurationIssues({
      NODE_ENV: "development",
      MPESA_ENVIRONMENT: "sandbox",
      BETTER_AUTH_URL: "http://localhost:3000",
    }),
    [],
  );
});
