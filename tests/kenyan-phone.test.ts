import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeKenyanPhone,
  normalizedKenyanPhoneSchema,
} from "../lib/kenyan-phone";

test("Kenyan phone numbers normalize to 254 format", () => {
  assert.equal(normalizeKenyanPhone("0712 345 678"), "254712345678");
  assert.equal(normalizeKenyanPhone("+254 (712) 345-678"), "254712345678");
  assert.equal(
    normalizedKenyanPhoneSchema.parse("254112345678"),
    "254112345678",
  );
});

test("invalid or non-Kenyan phone numbers are rejected", () => {
  assert.equal(normalizeKenyanPhone("072 123 456"), null);
  assert.equal(normalizeKenyanPhone("+1 212 555 0100"), null);
  assert.equal(normalizedKenyanPhoneSchema.safeParse("not a phone").success, false);
});
