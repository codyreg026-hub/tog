import assert from "node:assert/strict";
import test from "node:test";
import {
  canAccessQuoteDocument,
  createQuoteDocumentAccessToken,
  verifyQuoteDocumentAccessToken,
} from "../lib/quote-document-access";

function withSigningSecret<T>(callback: () => T): T {
  const previous = process.env.BETTER_AUTH_SECRET;
  process.env.BETTER_AUTH_SECRET = "quote-document-test-secret";
  try {
    return callback();
  } finally {
    if (previous === undefined) {
      delete process.env.BETTER_AUTH_SECRET;
    } else {
      process.env.BETTER_AUTH_SECRET = previous;
    }
  }
}

test("valid quote document share token returns only its signed quote ID", () => {
  withSigningSecret(() => {
    const token = createQuoteDocumentAccessToken("quote-123");
    assert.equal(verifyQuoteDocumentAccessToken(token), "quote-123");
  });
});

test("expired and tampered quote document tokens are rejected", () => {
  withSigningSecret(() => {
    const expiredToken = createQuoteDocumentAccessToken(
      "quote-expired",
      Date.now() - 8 * 24 * 60 * 60 * 1000,
    );
    const validToken = createQuoteDocumentAccessToken("quote-live");
    const [payload, signature] = validToken.split(".");
    const tamperedToken = `${payload}.${signature.startsWith("A") ? "B" : "A"}${signature.slice(1)}`;

    assert.equal(verifyQuoteDocumentAccessToken(expiredToken), null);
    assert.equal(verifyQuoteDocumentAccessToken(tamperedToken), null);
  });
});

test("document access allows active staff, the matching customer, or a valid share token", () => {
  const common = {
    quoteId: "quote-123",
    customerId: "customer-1",
    status: "SENT",
    tokenQuoteId: null,
  };

  assert.equal(
    canAccessQuoteDocument({
      ...common,
      viewer: { id: "staff-1", role: "SALES_AGENT", isActive: true },
    }),
    true,
  );
  assert.equal(
    canAccessQuoteDocument({
      ...common,
      viewer: { id: "customer-1", role: "CUSTOMER", isActive: true },
    }),
    true,
  );
  assert.equal(
    canAccessQuoteDocument({
      ...common,
      viewer: null,
      tokenQuoteId: "quote-123",
    }),
    true,
  );
  assert.equal(
    canAccessQuoteDocument({
      ...common,
      viewer: { id: "customer-2", role: "CUSTOMER", isActive: true },
    }),
    false,
  );
  assert.equal(
    canAccessQuoteDocument({
      ...common,
      viewer: { id: "staff-1", role: "SALES_AGENT", isActive: false },
    }),
    false,
  );
  assert.equal(
    canAccessQuoteDocument({
      ...common,
      status: "DRAFT",
      viewer: null,
      tokenQuoteId: "quote-123",
    }),
    false,
  );
});
