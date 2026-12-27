import { normalizeCoordinate } from "../../lib/coordinates";
import { categoryForGoogleTypes } from "../../lib/place-categories";
import type { TripPlace } from "../../types";
import type { GooglePlaceSelection } from "../trippy/maps/google-places";

type Request = <T>(path: string, options?: RequestInit) => Promise<T>;

/** A Google place the way the server takes it. */
export function googlePlaceInput(place: GooglePlaceSelection) {
  return {
    name: place.name,
    provider: "google",
    provider_place_id: place.id,
    provider_formatted_address: place.address,
    provider_locality_name: place.locality,
    provider_country_code: place.countryCode,
    provider_latitude: normalizeCoordinate(place.latitude, "latitude"),
    provider_longitude: normalizeCoordinate(place.longitude, "longitude"),
    provider_types: place.types,
  };
}

/**
 * Saves a Google place to a trip, and gives back the trip's own place. That one
 * knows its time zone, which is what the times beside it are read in.
 */
export function saveGooglePlace(request: Request, tripId: string, place: GooglePlaceSelection, sequence: number) {
  return request<TripPlace>(`/trips/${tripId}/places/`, {
    method: "POST",
    body: JSON.stringify({ category: categoryForGoogleTypes(place.types), place_input: googlePlaceInput(place), sequence }),
  });
}
