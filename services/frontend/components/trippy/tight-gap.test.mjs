// Run with `npm test`. Node reads the TypeScript by itself.
import assert from "node:assert/strict";
import { test } from "node:test";

import { isTight } from "./tight-gap.ts";

const item = (type, values = {}) => ({
  id: `${type}-1`, type, be_there_at: null, start_at: "2026-12-26T11:00:00Z", place: null, location_name: null,
  origin_place: null, origin_name: null, destination_place: null, destination_name: null, origin_item: null, destination_item: null, ...values,
});

test("a taxi from the hotel you leave is not tight, by place or by name", () => {
  assert.equal(isTight(item("hotel", { place: "p1" }), item("transport", { origin_place: "p1" })), false);
  assert.equal(isTight(item("hotel", { location_name: "Hotel Gòtic" }), item("transport", { origin_name: "hotel gotic" })), false);
});

test("a taxi from somewhere else is", () => {
  assert.equal(isTight(item("hotel", { place: "p1" }), item("transport", { origin_place: "p2" })), true);
  // Two places that share a name are still two places.
  assert.equal(isTight(item("hotel", { place: "p1", location_name: "Ibis" }), item("transport", { origin_place: "p2", origin_name: "Ibis" })), true);
});

test("a ride to a train with its waiting counted is not tight, whatever it was called", () => {
  const train = item("train", { location_name: "Madrid Puerta de Atocha", be_there_at: "2026-12-26T10:40:00Z" });
  assert.equal(isTight(item("transport", { destination_name: "Atocha" }), train), false);
  assert.equal(isTight(item("transport", { destination_name: "Atocha" }), { ...train, be_there_at: null }), true);
});

test("a ride that ends at another saved place still warns", () => {
  const flight = item("flight", { place: "airport", be_there_at: "2026-12-26T10:00:00Z" });
  assert.equal(isTight(item("transport", { destination_place: "city-hotel" }), flight), true);
  assert.equal(isTight(item("transport", { destination_place: "airport" }), flight), false);
});

test("changing from one timetable to another is tight in the same station", () => {
  const flight = item("flight", { place: "airport" });
  assert.equal(isTight(flight, item("train", { place: "airport" })), true);
  assert.equal(isTight(flight, item("train", { place: "airport", be_there_at: "2026-12-26T10:40:00Z" })), false);
  assert.equal(isTight(flight, item("transport", { origin_place: "airport" })), false);
});

test("a transfer added between two plans belongs to both", () => {
  assert.equal(isTight(item("restaurant"), item("transport", { origin_item: "restaurant-1" })), false);
});

test("nothing known about where is still worth a warning", () => {
  assert.equal(isTight(item("restaurant"), item("event")), true);
});
