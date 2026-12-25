// Run with `npm test`. Node reads the TypeScript by itself.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { frame, landPath, readLand } from "./coast.ts";

const land = readLand(JSON.parse(readFileSync(new URL("./land.json", import.meta.url), "utf8")));
const corfu = { longitude: 19.92, latitude: 39.62 };
const ioannina = { longitude: 20.85, latitude: 39.66 };

/** Whether a spot on the map is on land, by the even-odd rule. */
function onLand(path, [x, y]) {
  return path.split("M").filter(Boolean).some((part) => {
    const points = part.replace("Z", "").split("L").map((pair) => pair.split(" ").map(Number));
    return points.reduce((inside, [ax, ay], index) => {
      const [bx, by] = points[(index || points.length) - 1];
      return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !inside : inside;
    }, false);
  });
}

test("one place is in the middle, with its surroundings", () => {
  const view = frame([corfu], 64);
  assert.deepEqual(view.spots[0].map(Math.round), [32, 32]);
  assert.ok(view.north - view.south > 4);
});

test("several places all fit, west on the left and north at the top", () => {
  const [athens, thessaloniki] = frame([{ longitude: 23.73, latitude: 37.98 }, { longitude: 22.94, latitude: 40.64 }], 64).spots;
  for (const value of [...athens, ...thessaloniki]) assert.ok(value > 6 && value < 58);
  assert.ok(thessaloniki[0] < athens[0] && thessaloniki[1] < athens[1]);
});

test("land is land and sea is sea", () => {
  const view = frame([corfu, ioannina], 64);
  const path = landPath(land, view, 64);
  assert.ok(onLand(path, view.place(ioannina.longitude, ioannina.latitude)));
  assert.ok(!onLand(path, view.place(19, 39)), "the Ionian Sea");
});

test("a trip across the date line is one short hop", () => {
  const view = frame([{ longitude: 178.44, latitude: -18.14 }, { longitude: -171.77, latitude: -13.83 }], 64);
  assert.ok(view.north - view.south < 20);
  assert.ok(landPath(land, view, 64).length > 0, "Fiji and Samoa");
});

test("nothing is drawn far outside the square", () => {
  const view = frame([{ longitude: 37.6, latitude: 55.75 }], 64);
  const numbers = landPath(land, view, 64).match(/-?\d+\.\d/g).map(Number);
  assert.ok(Math.min(...numbers) >= -2 && Math.max(...numbers) <= 66);
});
