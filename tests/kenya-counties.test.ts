import assert from "node:assert/strict";
import test from "node:test";
import { isKenyanCounty, KENYA_COUNTIES } from "../lib/kenya-counties";

test("the canonical Kenyan county list contains 47 unique valid names", () => {
  assert.equal(KENYA_COUNTIES.length, 47);
  assert.equal(new Set(KENYA_COUNTIES).size, 47);
  assert.equal(isKenyanCounty("Nairobi City"), true);
  assert.equal(isKenyanCounty("Nairobi"), false);
  assert.equal(isKenyanCounty("Not a county"), false);
});
