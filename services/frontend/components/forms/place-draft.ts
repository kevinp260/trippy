import { normalizeCoordinatePair } from "../../lib/coordinates";
import type { TripPlace, TripPlaceCategory } from "../../types";

/** A place being chosen: one of the trip's own, or only a name so far. */
export type EndpointPlaceDraft = {
  placeId: string;
  saveAsPlace: boolean;
  name: string;
  address: string;
  mapsUrl: string;
  latitude: string;
  longitude: string;
  localityName: string;
  countryCode: string;
  provider: "custom" | "google";
  providerPlaceId: string;
  providerTypes: string[];
};

export type PlaceReferencePayload = {
  place_id?: string;
  place_input?: Record<string, string | string[]>;
  category: TripPlaceCategory;
};

export function emptyEndpointDraft(values?: Partial<EndpointPlaceDraft>): EndpointPlaceDraft {
  return {
    placeId: "",
    saveAsPlace: false,
    name: "",
    address: "",
    mapsUrl: "",
    latitude: "",
    longitude: "",
    localityName: "",
    countryCode: "",
    provider: "custom",
    providerPlaceId: "",
    providerTypes: [],
    ...values,
  };
}

export function endpointReference(
  draft: EndpointPlaceDraft,
  category: TripPlaceCategory,
): PlaceReferencePayload | null {
  if (draft.placeId) return { place_id: draft.placeId, category };
  if (!draft.saveAsPlace || !draft.name.trim()) return null;

  const placeInput: Record<string, string | string[]> = {
    name: draft.name.trim(),
    provider: draft.provider,
  };
  if (draft.address.trim()) placeInput.address = draft.address.trim();
  if (draft.localityName.trim()) placeInput.locality_name = draft.localityName.trim();
  if (draft.countryCode.trim()) placeInput.country_code = draft.countryCode.trim().toUpperCase();
  const coordinates = normalizeCoordinatePair(draft.latitude, draft.longitude);
  if (coordinates) {
    placeInput.latitude = coordinates.latitude;
    placeInput.longitude = coordinates.longitude;
  }
  if (draft.provider === "google") {
    placeInput.provider_place_id = draft.providerPlaceId;
    placeInput.provider_formatted_address = draft.address;
    placeInput.provider_locality_name = draft.localityName;
    placeInput.provider_country_code = draft.countryCode.toUpperCase();
    if (coordinates) {
      placeInput.provider_latitude = coordinates.latitude;
      placeInput.provider_longitude = coordinates.longitude;
    }
    placeInput.provider_types = draft.providerTypes;
    delete placeInput.address;
    delete placeInput.locality_name;
    delete placeInput.country_code;
    delete placeInput.latitude;
    delete placeInput.longitude;
  }
  return { place_input: placeInput, category };
}

export function draftFromTripPlace(tripPlace: TripPlace): EndpointPlaceDraft {
  return emptyEndpointDraft({
    placeId: tripPlace.place.id,
    saveAsPlace: true,
    name: tripPlace.label || tripPlace.place.name,
    address: tripPlace.place.effective_address ?? "",
    latitude: tripPlace.place.effective_latitude ?? "",
    longitude: tripPlace.place.effective_longitude ?? "",
    localityName: tripPlace.place.effective_locality_name ?? "",
    countryCode: tripPlace.place.effective_country_code,
    provider: tripPlace.place.provider,
    providerPlaceId: tripPlace.place.provider_place_id,
    providerTypes: tripPlace.place.provider_types,
  });
}
