import type { TripPlaceCategory } from "../types";

/** The categories a saved place can be filed under, in the order they are offered. */
export const placeCategories: TripPlaceCategory[] = [
  "city",
  "airport",
  "station",
  "hotel",
  "venue",
  "restaurant",
  "activity",
  "other",
];

/**
 * Picks a category from the types Google returns, so the field arrives filled in.
 *
 * Ordered most specific first: an airport is also a point of interest, and a
 * station is also a transit stop, so the broader matches have to come last or
 * they would swallow the precise ones.
 */
export function categoryForGoogleTypes(types: readonly string[]): TripPlaceCategory {
  if (types.includes("airport")) return "airport";
  if (types.some((type) => ["train_station", "transit_station", "bus_station"].includes(type))) return "station";
  if (types.some((type) => ["lodging", "hotel"].includes(type))) return "hotel";
  if (types.some((type) => ["restaurant", "cafe", "bar"].includes(type))) return "restaurant";
  if (types.some((type) => ["stadium", "event_venue", "performing_arts_theater"].includes(type))) return "venue";
  if (types.some((type) => ["tourist_attraction", "museum", "amusement_park"].includes(type))) return "activity";
  if (types.some((type) => ["locality", "administrative_area_level_1", "country"].includes(type))) return "city";
  return "other";
}
