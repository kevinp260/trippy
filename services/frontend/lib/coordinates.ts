export type CoordinateType = "latitude" | "longitude";

export function normalizeCoordinate(value: string | number, type: CoordinateType) {
  const raw = String(value).trim();
  const parsed = Number(raw);
  const limit = type === "latitude" ? 90 : 180;

  if (!raw || !Number.isFinite(parsed)) {
    throw new Error(`Enter a valid ${type}.`);
  }
  if (parsed < -limit || parsed > limit) {
    throw new Error(`${type === "latitude" ? "Latitude" : "Longitude"} must be between ${-limit} and ${limit}.`);
  }
  return parsed.toFixed(7);
}

export function normalizeCoordinatePair(latitude: string, longitude: string) {
  const hasLatitude = Boolean(latitude.trim());
  const hasLongitude = Boolean(longitude.trim());
  if (!hasLatitude && !hasLongitude) return null;
  if (hasLatitude !== hasLongitude) {
    throw new Error("Enter both latitude and longitude.");
  }
  return {
    latitude: normalizeCoordinate(latitude, "latitude"),
    longitude: normalizeCoordinate(longitude, "longitude"),
  };
}
