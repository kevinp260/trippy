import { loadGooglePlacesLibrary } from "./google-loader";

/** A place as Google describes it, ready to be saved with a trip. */
export type GooglePlaceSelection = {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  types: string[];
  locality: string;
  countryCode: string;
};

export type GoogleSuggestion = {
  id: string;
  name: string;
  detail: string;
  /** Asks for the place itself. One search and one pick are billed together. */
  pick: () => Promise<GooglePlaceSelection>;
};

export const GOOGLE_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

/** Google takes a search and the pick that ends it as one session. */
let session: google.maps.places.AutocompleteSessionToken | null = null;

async function describe(place: google.maps.places.Place): Promise<GooglePlaceSelection> {
  await place.fetchFields({ fields: ["id", "displayName", "formattedAddress", "location", "types", "addressComponents"] });
  session = null;
  if (!place.id || !place.displayName || !place.location) throw new Error("Google has no details for this place.");
  const parts = place.addressComponents ?? [];
  const locality = parts.find((part) => part.types.some((type) => ["locality", "postal_town", "administrative_area_level_2", "administrative_area_level_1"].includes(type)));
  const country = parts.find((part) => part.types.includes("country"));
  return {
    id: place.id,
    name: place.displayName,
    address: place.formattedAddress ?? "",
    latitude: place.location.lat(),
    longitude: place.location.lng(),
    types: place.types ?? [],
    locality: locality?.longText ?? "",
    countryCode: country?.shortText?.toUpperCase() ?? "",
  };
}

/** Up to five places for what was typed. `near` puts the ones around a trip first. */
export async function suggestPlaces(input: string, { cities = false, near }: {
  cities?: boolean;
  near?: { lat: number; lng: number } | null;
} = {}): Promise<GoogleSuggestion[]> {
  if (!GOOGLE_KEY) return [];
  const { AutocompleteSessionToken, AutocompleteSuggestion } = await loadGooglePlacesLibrary(GOOGLE_KEY);
  session ??= new AutocompleteSessionToken();
  const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
    input,
    sessionToken: session,
    ...(cities ? { includedPrimaryTypes: ["locality", "administrative_area_level_1", "administrative_area_level_2", "country", "island"] } : {}),
    ...(near ? { locationBias: { center: near, radius: 50000 } } : {}),
  });
  return suggestions.flatMap(({ placePrediction }) => (placePrediction ? [{
    id: placePrediction.placeId,
    name: placePrediction.mainText?.text ?? placePrediction.text.text,
    detail: placePrediction.secondaryText?.text ?? "",
    pick: () => describe(placePrediction.toPlace()),
  }] : []));
}
