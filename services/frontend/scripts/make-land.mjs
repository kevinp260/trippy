/*
 * Draws `components/kit/land.json`: the world's countries, small enough for the
 * little maps in the list of trips. Run it only to change how fine they are:
 *
 *   npx --yes --package=world-atlas@2 -- node scripts/make-land.mjs <path to world-atlas/countries-50m.json>
 *
 * The shapes are Natural Earth 1:50m, which is in the public domain.
 *
 * The file is a list of outlines. Each is [x, y, dx, dy, dx, dy, …] in
 * fiftieths of a degree, every pair a step from the one before.
 */
import { readFileSync, writeFileSync } from "node:fs";

const TOLERANCE = 0.04;
const PER_DEGREE = 50;

const world = JSON.parse(readFileSync(process.argv[2], "utf8"));
const { scale, translate } = world.transform;

const arcs = world.arcs.map((arc) => {
  let x = 0;
  let y = 0;
  return thin(arc.map(([dx, dy]) => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]));
});

/** Drops the points a line can do without (Douglas-Peucker). */
function thin(line) {
  if (line.length < 3) return line;
  const kept = new Set([0, line.length - 1]);
  const spans = [[0, line.length - 1]];
  while (spans.length) {
    const [from, to] = spans.pop();
    const [ax, ay] = line[from];
    const dx = line[to][0] - ax;
    const dy = line[to][1] - ay;
    const length = Math.hypot(dx, dy);
    let furthest = 0;
    let at = -1;
    for (let index = from + 1; index < to; index += 1) {
      const px = line[index][0] - ax;
      const py = line[index][1] - ay;
      const away = length ? Math.abs(dy * px - dx * py) / length : Math.hypot(px, py);
      if (away > furthest) { furthest = away; at = index; }
    }
    if (furthest > TOLERANCE) { kept.add(at); spans.push([from, at], [at, to]); }
  }
  return line.filter((_, index) => kept.has(index));
}

const outline = (ring) => ring.flatMap((index, order) => {
  const arc = index < 0 ? [...arcs[~index]].reverse() : arcs[index];
  return order ? arc.slice(1) : arc;
});

const outlines = world.objects.countries.geometries
  .flatMap((country) => (country.type === "Polygon" ? [country.arcs] : country.arcs ?? []))
  .map(([outer]) => {
    const steps = [];
    let x = 0;
    let y = 0;
    for (const [lon, lat] of outline(outer)) {
      const nextX = Math.round(lon * PER_DEGREE);
      const nextY = Math.round(lat * PER_DEGREE);
      if (steps.length && nextX === x && nextY === y) continue;
      steps.push(nextX - x, nextY - y);
      x = nextX;
      y = nextY;
    }
    return steps;
  })
  .filter((steps) => steps.length >= 6);

writeFileSync(new URL("../components/kit/land.json", import.meta.url), `${JSON.stringify(outlines)}\n`);
console.log(`${outlines.length} outlines`);
