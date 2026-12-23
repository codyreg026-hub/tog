import assert from "node:assert/strict";
import test from "node:test";
import { calculateQuoteServicePresetRateCents } from "../lib/quote-presets";

test("service preset rates are 20 percent of the equipment subtotal, rounded to cents", () => {
  assert.equal(calculateQuoteServicePresetRateCents(1_000_000), 200_000);
  assert.equal(calculateQuoteServicePresetRateCents(10_003), 2_001);
  assert.equal(calculateQuoteServicePresetRateCents(0), 0);
});
