"use client";

import { Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { loadGooglePlacesLibrary } from "./google-loader";
import styles from "./maps.module.css";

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

export function GooglePlaceAutocomplete({
  apiKey,
  onSelect,
}: {
  apiKey: string;
  onSelect: (selection: GooglePlaceSelection) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let autocomplete: google.maps.places.PlaceAutocompleteElement | null = null;

    void loadGooglePlacesLibrary(apiKey)
      .then(({ PlaceAutocompleteElement }) => {
        if (cancelled || !hostRef.current) return;
        autocomplete = new PlaceAutocompleteElement({
          description: "Search Google Places",
          noInputIcon: true,
          placeholder: "Search airports, hotels, venues, and places",
        });
        autocomplete.className = styles.googlePlaceAutocomplete;
        autocomplete.addEventListener("gmp-select", async (event) => {
          try {
            const place = event.placePrediction.toPlace();
            await place.fetchFields({ fields: ["id", "displayName", "formattedAddress", "location", "types", "addressComponents"] });
            if (cancelled || !place.id || !place.displayName || !place.location) return;
            const components = (place as google.maps.places.Place & {
              addressComponents?: Array<{ longText?: string; shortText?: string; types: string[] }>;
            }).addressComponents ?? [];
            const localityComponent = components.find((component) =>
              component.types.some((type) => ["locality", "postal_town", "administrative_area_level_2", "administrative_area_level_1"].includes(type)),
            );
            const countryComponent = components.find((component) => component.types.includes("country"));
            onSelect({
              id: place.id,
              name: place.displayName,
              address: place.formattedAddress ?? "",
              latitude: place.location.lat(),
              longitude: place.location.lng(),
              types: place.types ?? [],
              locality: localityComponent?.longText ?? "",
              countryCode: countryComponent?.shortText?.toUpperCase() ?? "",
            });
          } catch {
            if (!cancelled) setError(true);
          }
        });
        autocomplete.addEventListener("gmp-error", () => setError(true));
        hostRef.current.replaceChildren(autocomplete);
      })
      .catch(() => setError(true));

    return () => {
      cancelled = true;
      autocomplete?.remove();
    };
  }, [apiKey, onSelect]);

  return (
    <div className={styles.googlePlaceSearch}>
      <div className={styles.googlePlaceSearchField}>
        <Search aria-hidden="true" className={styles.googlePlaceSearchIcon} size={17} strokeWidth={1.9} />
        <div ref={hostRef} />
      </div>
      {error ? <small>Place search is unavailable.</small> : null}
    </div>
  );
}
