"use client";

import { MapPin, Search } from "lucide-react";
import { useMemo, useState } from "react";

import { normalizeCoordinate, normalizeCoordinatePair } from "../../lib/coordinates";
import type { TripPlace, TripPlaceCategory } from "../../types";
import { GooglePlaceAutocomplete, type GooglePlaceSelection } from "../trippy/maps/google-place-autocomplete";
import { Field, SearchInput, TextInput } from "./field-controls";
import { MapsUrlField } from "./maps-url-field";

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

function draftFromTripPlace(tripPlace: TripPlace): EndpointPlaceDraft {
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
}: {
  label: string;
  tripId: string;
  tripPlaces: TripPlace[];
  value: EndpointPlaceDraft;
  onChange: (value: EndpointPlaceDraft) => void;
}) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const [savedQuery, setSavedQuery] = useState("");
  const [googleSearchOpen, setGoogleSearchOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(Boolean(value.name && !value.placeId));
  const [coordinateError, setCoordinateError] = useState<string | null>(null);
  const filteredTripPlaces = useMemo(() => {
    const query = savedQuery.trim().toLowerCase();
    if (!query) return tripPlaces.slice(0, 6);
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

  function update(patch: Partial<EndpointPlaceDraft>) {
    setCoordinateError(null);
    onChange({ ...value, ...patch });
  }

  function normalizeManualCoordinates() {
    try {
      const coordinates = normalizeCoordinatePair(value.latitude, value.longitude);
      setCoordinateError(null);
      if (coordinates) update(coordinates);
    } catch (error) {
      setCoordinateError(error instanceof Error ? error.message : "Enter valid coordinates.");
    }
  }

  function selectGooglePlace(selection: GooglePlaceSelection) {
    onChange(emptyEndpointDraft({
      saveAsPlace: true,
      name: selection.name,
      address: selection.address,
      latitude: normalizeCoordinate(selection.latitude, "latitude"),
      longitude: normalizeCoordinate(selection.longitude, "longitude"),
      localityName: selection.locality,
      countryCode: selection.countryCode,
      provider: "google",
      providerPlaceId: selection.id,
      providerTypes: selection.types,
    }));
    setManualOpen(true);
  }

  return (
    <section aria-label={label} className="place-endpoint field-full">
      <h3><MapPin aria-hidden="true" size={16} />{label}</h3>
      <div className="place-endpoint-saved">
        <Field
          label="Saved trip places"
          helpText="Search exact places already attached to this trip before adding a new one."
          fullWidth
        >
          <SearchInput
            aria-label={`${label} saved place search`}
            placeholder="Search saved places"
            value={savedQuery}
            onChange={(event) => setSavedQuery(event.target.value)}
          />
        </Field>
        {selectedTripPlace ? (
          <div className="place-endpoint-selection">
            <span>
              <strong>{selectedTripPlace.label || selectedTripPlace.place.name}</strong>
              <small>{selectedTripPlace.place.effective_address || selectedTripPlace.place.effective_locality_name || selectedTripPlace.category}</small>
            </span>
            <button
              className="button button-secondary"
              type="button"
              onClick={() => onChange(emptyEndpointDraft({ name: value.name, mapsUrl: value.mapsUrl }))}
            >
              Clear
            </button>
          </div>
        ) : (
          <div className="place-endpoint-results" aria-label={`${label} saved place results`}>
            {filteredTripPlaces.map((tripPlace) => (
              <button
                key={tripPlace.id}
                type="button"
                onClick={() => {
                  onChange(draftFromTripPlace(tripPlace));
                  setSavedQuery("");
                }}
              >
                <strong>{tripPlace.label || tripPlace.place.name}</strong>
                <span>{tripPlace.place.effective_address || tripPlace.place.effective_locality_name || tripPlace.category}</span>
              </button>
            ))}
            {!filteredTripPlaces.length ? (
              <p>No saved places match.</p>
            ) : null}
          </div>
        )}
      </div>

      {apiKey ? (
        <div className="place-endpoint-google">
          <button
            className="button button-secondary"
            type="button"
            onClick={() => setGoogleSearchOpen((current) => !current)}
          >
            <Search aria-hidden="true" size={16} />
            {googleSearchOpen ? "Hide Google search" : "Search Google"}
          </button>
          {googleSearchOpen ? <GooglePlaceAutocomplete apiKey={apiKey} onSelect={selectGooglePlace} /> : null}
        </div>
      ) : null}

      <details
        className="place-endpoint-manual"
        onToggle={(event) => setManualOpen(event.currentTarget.open)}
        open={manualOpen}
      >
        <summary>Maps URL or manual place details</summary>
        <div className="place-endpoint-grid">
          <MapsUrlField
            onChange={(mapsUrl) => update({ mapsUrl, placeId: "", provider: "custom", providerPlaceId: "" })}
            onResolved={(result) => update({
              saveAsPlace: true,
              name: value.name || result.name || "",
              address: value.address || result.address || "",
              latitude: result.latitude || value.latitude,
              longitude: result.longitude || value.longitude,
            })}
            tripId={tripId}
            value={value.mapsUrl}
          />
          <Field label="Place name"><TextInput value={value.name} onChange={(event) => update({ name: event.target.value, placeId: "" })} /></Field>
          <Field label="Address"><TextInput value={value.address} onChange={(event) => update({ address: event.target.value, placeId: "" })} /></Field>
          <Field label="City or region"><TextInput value={value.localityName} onChange={(event) => update({ localityName: event.target.value, placeId: "" })} /></Field>
          <Field label="Country code"><TextInput maxLength={2} value={value.countryCode} onChange={(event) => update({ countryCode: event.target.value.toUpperCase(), placeId: "" })} /></Field>
          <Field label="Latitude" helpText={coordinateError ?? "Stored to 7 decimal places."}><TextInput inputMode="decimal" value={value.latitude} onBlur={normalizeManualCoordinates} onChange={(event) => update({ latitude: event.target.value, placeId: "" })} /></Field>
          <Field label="Longitude" helpText={coordinateError ?? "Stored to 7 decimal places."}><TextInput inputMode="decimal" value={value.longitude} onBlur={normalizeManualCoordinates} onChange={(event) => update({ longitude: event.target.value, placeId: "" })} /></Field>
          <label className="place-endpoint-save">
            <input checked={value.saveAsPlace} onChange={(event) => update({ saveAsPlace: event.target.checked })} type="checkbox" />
            <span>Save this exact point in the trip place library</span>
          </label>
          {!value.saveAsPlace && value.name ? <small className="place-endpoint-unresolved">This endpoint will remain text only until it is resolved.</small> : null}
        </div>
      </details>
    </section>
  );
}
