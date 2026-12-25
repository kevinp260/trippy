/* The sums behind the little map of a trip. No React here, so `npm test` can read it. */

export type Place = { longitude: number; latitude: number };

type Point = [x: number, y: number];
export type Land = { points: Float32Array; west: number; east: number; south: number; north: number };

/** The least a map shows, in degrees from top to bottom: an island and what it lies off. */
const LEAST = 4.6;
const MOST = 100;

/** Reads `land.json`: steps in fiftieths of a degree. See scripts/make-land.mjs. */
export function readLand(outlines: readonly (readonly number[])[]): Land[] {
  return outlines.map((steps) => {
    const points = new Float32Array(steps.length);
    let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
    let x = 0, y = 0;
    for (let index = 0; index < steps.length; index += 2) {
      x += steps[index];
      y += steps[index + 1];
      const longitude = x / 50, latitude = y / 50;
      points[index] = longitude;
      points[index + 1] = latitude;
      west = Math.min(west, longitude); east = Math.max(east, longitude);
      south = Math.min(south, latitude); north = Math.max(north, latitude);
    }
    return { points, west, east, south, north };
  });
}

/** The same meridian, on the side of the world nearest to `near`. */
const beside = (longitude: number, near: number) => longitude - 360 * Math.round((longitude - near) / 360);

/** A square map around some places: where it is, and a place's spot on it. */
export function frame(places: readonly Place[], size: number) {
  const first = places[0].longitude;
  const longitudes = places.map((place) => beside(place.longitude, first));
  const latitudes = places.map((place) => place.latitude);
  const longitude = (Math.min(...longitudes) + Math.max(...longitudes)) / 2;
  const latitude = (Math.min(...latitudes) + Math.max(...latitudes)) / 2;
  // A degree of longitude is shorter the further from the equator it is.
  const narrow = Math.max(0.2, Math.cos(latitude * Math.PI / 180));
  const spread = Math.max(Math.max(...latitudes) - Math.min(...latitudes), (Math.max(...longitudes) - Math.min(...longitudes)) * narrow);
  const span = Math.min(MOST, Math.max(LEAST, spread * 1.7));
  const scale = size / span;
  const place = (lon: number, lat: number): Point => [size / 2 + (lon - longitude) * narrow * scale, size / 2 - (lat - latitude) * scale];
  return {
    longitude,
    west: longitude - span / 2 / narrow,
    east: longitude + span / 2 / narrow,
    south: latitude - span / 2,
    north: latitude + span / 2,
    place,
    spots: places.map((entry, index) => place(longitudes[index], entry.latitude)),
  };
}

/** What of an outline falls inside the square, a little past its edge so no line runs along it. */
function clip(outline: Point[], size: number): Point[] {
  const edge = 2;
  const sides: Array<[axis: 0 | 1, limit: number, sign: 1 | -1]> = [[0, -edge, 1], [0, size + edge, -1], [1, -edge, 1], [1, size + edge, -1]];
  return sides.reduce<Point[]>((points, [axis, limit, sign]) => {
    const inside = (point: Point) => (point[axis] - limit) * sign >= 0;
    return points.flatMap((point, index) => {
      const before = points[(index || points.length) - 1];
      const crossing = (): Point => {
        const share = (limit - before[axis]) / (point[axis] - before[axis]);
        return [before[0] + (point[0] - before[0]) * share, before[1] + (point[1] - before[1]) * share];
      };
      if (inside(point)) return inside(before) ? [point] : [crossing(), point];
      return inside(before) ? [crossing()] : [];
    });
  }, outline);
}

/** The land in a frame, as one SVG path. */
export function landPath(land: readonly Land[], view: ReturnType<typeof frame>, size: number) {
  let path = "";
  for (const outline of land) {
    if (outline.south > view.north || outline.north < view.south) continue;
    for (const shift of [-360, 0, 360]) {
      if (outline.west + shift > view.east || outline.east + shift < view.west) continue;
      const points: Point[] = [];
      for (let index = 0; index < outline.points.length; index += 2) points.push(view.place(outline.points[index] + shift, outline.points[index + 1]));
      const shown = clip(points, size);
      if (shown.length > 2) path += `M${shown.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;
    }
  }
  return path;
}
