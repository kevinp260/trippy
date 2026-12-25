// Run with `npm test`. Node reads the TypeScript by itself.
import assert from "node:assert/strict";
import { test } from "node:test";

import { thingsToSort } from "./to-sort.ts";

const trip = { start_date: "2027-04-03", end_date: "2027-04-17" };
const cities = [{ label: "Tokyo" }, { label: "Kyoto" }];
const ride = (type, day, to) => ({ type, status: "planned", day, to });
const sort = (over = {}) => thingsToSort({
  trip, items: [], nights: new Map(), destinations: cities, dayOf: (item) => item.day, placeWords: (item) => item.to ?? "", ...over,
}).map(({ title, text }) => `${title}: ${text}`);

test("an empty trip asks for the way there, a bed and the way between its cities", () => {
  assert.deepEqual(sort(), [
    "How you get there: Nothing to Tokyo yet",
    "Where you sleep: 14 nights without a stay",
    "Tokyo to Kyoto: Nothing between them yet",
  ]);
});

test("the way back is asked for once there is a way there", () => {
  const items = [ride("flight", "2027-04-02", "Tokyo Haneda"), ride("train", "2027-04-09", "Kyoto Station")];
  assert.deepEqual(sort({ items }), ["Where you sleep: 14 nights without a stay", "How you get back: Nothing home yet"]);
});

test("only the nights without a stay count", () => {
  const nights = new Map(["2027-04-03", "2027-04-04"].map((day) => [day, true]));
  assert.ok(sort({ nights }).includes("Where you sleep: 12 nights without a stay"));
});

test("a trip with nothing yet asks where and when", () => {
  assert.deepEqual(sort({ trip: { start_date: null, end_date: null }, destinations: [] }), ["Where you go: Not on the globe yet", "When you go: No dates yet"]);
});

test("a day trip needs no bed and no second question about the way", () => {
  const day = { start_date: "2027-05-01", end_date: "2027-05-01" };
  assert.deepEqual(sort({ trip: day, destinations: [{ label: "Berat" }], items: [ride("bus", "2027-05-01", "Berat")] }), []);
});
