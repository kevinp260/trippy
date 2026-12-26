// Run with `npm test`. Node reads the TypeScript by itself.
import assert from "node:assert/strict";
import { test } from "node:test";

import { hasBeen } from "./undated.ts";

const now = Date.parse("2026-12-26T12:00:00Z");
const trip = (title, media_count = 0, dates = {}) => ({ title, media_count, start_date: null, end_date: null, ...dates });

test("a year gone by or photos say that a trip has been", () => {
  assert.equal(hasBeen(trip("Summer 2022"), [], now), true);
  assert.equal(hasBeen(trip("Halkidiki", 14), [], now), true);
});

test("an idea has not been", () => {
  assert.equal(hasBeen(trip("Norway idea"), [], now), false);
  assert.equal(hasBeen(trip("Summer 2027", 2), [], now), false);
  assert.equal(hasBeen(trip("New Year 2026"), [], now), false);
});

test("something still ahead on the plan wins over photos", () => {
  assert.equal(hasBeen(trip("Rome", 3), [{ be_there_at: null, start_at: "2027-01-03T10:00:00Z", end_at: null }], now), false);
});

test("dates decide by themselves", () => {
  assert.equal(hasBeen(trip("Rome 2022", 3, { start_date: "2027-01-03" }), [], now), false);
});
