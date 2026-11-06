"use client";

import { ChevronDown, MapPin, Plus, X } from "lucide-react";
import { useMemo, useState } from "react";

import { normalizeCoordinatePair } from "../../lib/coordinates";
import type { TripPlace, TripPlaceCategory } from "../../types";
import { Field, SearchInput } from "./field-controls";
import { PlaceDialog } from "./place-dialog";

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
export function PlaceEndpointField({
  label,
  tripId,
  tripPlaces,
  value,
  onChange,
  onPlaceCreated,
}: {
  label: string;
  tripId: string;
  tripPlaces: TripPlace[];
  value: EndpointPlaceDraft;
  onChange: (value: EndpointPlaceDraft) => void;
  /** Lets the parent add a new place to the list every endpoint searches. */
  onPlaceCreated?: (place: TripPlace) => void;
}) {
  const [savedQuery, setSavedQuery] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);

  // The list stays shut until something is typed: open, it pushed every
  // field below it down the page for each endpoint on the form.
  const searching = savedQuery.trim().length > 0;
  const filteredTripPlaces = useMemo(() => {
    const query = savedQuery.trim().toLowerCase();
    if (!query) return [];
    return tripPlaces.filter((tripPlace) => {
      const place = tripPlace.place;
      return [
        tripPlace.label,
        place.name,
        place.effective_address,
        place.effective_locality_name,
        place.effective_country_code,
        tripPlace.category,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(query);
    }).slice(0, 8);
  }, [savedQuery, tripPlaces]);

  const selectedTripPlace = value.placeId
    ? tripPlaces.find((tripPlace) => tripPlace.place.id === value.placeId) ?? null
    : null;

  // An endpoint entered as plain text before saved places were required. It is
  // still a chosen endpoint, so it gets a card too — just one that says it is
  // not in the library.
  const unsavedName = !selectedTripPlace && value.name.trim() ? value.name.trim() : null;
  const hasSelection = Boolean(selectedTripPlace || unsavedName);

  function clearSelection() {
    setDetailsOpen(false);
    onChange(emptyEndpointDraft());
  }

  function selectTripPlace(tripPlace: TripPlace) {
    setSavedQuery("");
    setDetailsOpen(false);
    onChange(draftFromTripPlace(tripPlace));
  }

  const place = selectedTripPlace?.place;
  const detailRows = place
    ? ([
        ["Category", selectedTripPlace?.category],
        ["City or region", place.effective_locality_name],
        ["Country", place.effective_country_code],
        ["Coordinates",
          place.effective_latitude && place.effective_longitude
            ? `${place.effective_latitude}, ${place.effective_longitude}`
            : null],
      ] as const).filter(([, detail]) => Boolean(detail))
    : [];

  return (
    <section aria-label={label} className="place-endpoint field-full">
      <h3><MapPin aria-hidden="true" size={16} />{label}</h3>

      {hasSelection ? (
        /* Once a place is chosen the search, the results and the add button all
           go. A finished endpoint used to look exactly like an unfinished one. */
        <div className="place-endpoint-card">
          <div className="place-endpoint-card-main">
            <span className="place-endpoint-card-text">
              <strong>{selectedTripPlace ? selectedTripPlace.label || place?.name : unsavedName}</strong>
              <small>
                {selectedTripPlace
                  ? place?.effective_address || place?.effective_locality_name || selectedTripPlace.category
                  : "Not saved to this trip"}
              </small>
            </span>
            <div className="place-endpoint-card-actions">
              {detailRows.length > 0 ? (
                <button
                  aria-expanded={detailsOpen}
                  aria-label={detailsOpen ? "Hide place details" : "Show place details"}
                  className="place-endpoint-card-toggle"
                  data-open={detailsOpen ? "true" : "false"}
                  type="button"
                  onClick={() => setDetailsOpen((current) => !current)}
                >
                  <ChevronDown aria-hidden="true" size={16} />
                </button>
              ) : null}
              <button
                aria-label={`Clear ${label.toLowerCase()} place`}
                className="place-endpoint-card-clear"
                type="button"
                onClick={clearSelection}
              >
                <X aria-hidden="true" size={16} />
              </button>
            </div>
          </div>
          {detailsOpen && detailRows.length > 0 ? (
            <dl className="place-endpoint-card-details">
              {detailRows.map(([term, detail]) => (
                <div key={term}>
                  <dt>{term}</dt>
                  <dd>{detail}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      ) : (
        <div className="place-endpoint-saved">
          <div className="place-endpoint-search-row">
            <Field
              fullWidth
              helpText={tripPlaces.length
                ? `Type to search ${tripPlaces.length} place${tripPlaces.length === 1 ? "" : "s"} saved on this trip, or add a new one.`
                : "No places saved on this trip yet. Add one to use it here and on other items."}
              label="Saved trip places"
            >
              <SearchInput
                placeholder="Search saved places"
                value={savedQuery}
                onChange={(event) => setSavedQuery(event.target.value)}
              />
            </Field>
            <button
              className="button button-secondary place-endpoint-add"
              type="button"
              onClick={() => setDialogOpen(true)}
            >
              <Plus aria-hidden="true" size={16} />
              Add a place
            </button>
          </div>
          {searching ? <div className="place-endpoint-results">
            {filteredTripPlaces.length === 0 ? (
              <p className="place-endpoint-empty">
                No saved places match. Add one to use it here and on other items.
              </p>
            ) : (
              filteredTripPlaces.map((tripPlace) => (
                <button key={tripPlace.id} type="button" onClick={() => selectTripPlace(tripPlace)}>
                  <strong>{tripPlace.label || tripPlace.place.name}</strong>
                  <span>
                    {tripPlace.place.effective_address
                      || tripPlace.place.effective_locality_name
                      || tripPlace.category}
                  </span>
                </button>
              ))
            )}
          </div> : null}
        </div>
      )}

      <PlaceDialog
        open={dialogOpen}
        sequence={tripPlaces.length}
        tripId={tripId}
        onClose={() => setDialogOpen(false)}
        onCreated={(created) => {
          onPlaceCreated?.(created);
          selectTripPlace(created);
        }}
      />
    </section>
  );
}
