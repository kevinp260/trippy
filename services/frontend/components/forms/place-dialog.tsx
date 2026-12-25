"use client";

import { Plus, Save, ScanSearch } from "lucide-react";
import type { FormEvent } from "react";
import { useCallback, useEffect, useRef, useState } from "react";

import { normalizeCoordinate, normalizeCoordinatePair } from "../../lib/coordinates";
import { categoryForGoogleTypes, placeCategories } from "../../lib/place-categories";
import type { MapsUrlVerification, TripPlace, TripPlaceCategory } from "../../types";
import { useAuth } from "../layout/auth-provider";
import { formatRequestError } from "../trippy/common";
import type { GooglePlaceSelection } from "../trippy/maps/google-place-autocomplete";
import { GooglePlaceAutocomplete } from "../trippy/maps/google-place-autocomplete";
import {
  Button, Disclosure, Field, FieldGrid, FormMessage, Segmented, SelectInput, Sheet, TextInput, type SelectOption,
} from "../kit";

/**
 * Adds a place to a trip's library, from Google, a Maps URL, or by hand.
 *
 * One dialog for the trip page and for the forms, so a place is described the
 * same way wherever it is added, and every place created is saved to the trip.
 */

type PlaceEntryMode = "google" | "url" | "manual";

const categoryOptions: SelectOption[] = placeCategories.map((category) => ({
  value: category,
  label: category,
}));

export function PlaceDialog({
  open,
  tripId,
  sequence,
  onClose,
  onCreated,
}: {
  open: boolean;
  tripId: string;
  /** Where the new place lands in the trip's own ordering. */
  sequence: number;
  onClose: () => void;
  onCreated: (place: TripPlace) => void;
}) {
  const { authorizedRequest } = useAuth();
  const googleMapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  const [mode, setMode] = useState<PlaceEntryMode>(googleMapsApiKey ? "google" : "url");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [mapsUrl, setMapsUrl] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [category, setCategory] = useState<TripPlaceCategory>("other");
  const [googlePlace, setGooglePlace] = useState<GooglePlaceSelection | null>(null);
  const [verification, setVerification] = useState<MapsUrlVerification | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const formRef = useRef<HTMLFormElement | null>(null);

  const resetDraft = useCallback(() => {
    setName("");
    setAddress("");
    setMapsUrl("");
    setLatitude("");
    setLongitude("");
    setCategory("other");
    setGooglePlace(null);
    setVerification(null);
    setError(null);
  }, []);

  // A fresh dialog every time it opens; a half-filled draft from a previous
  // endpoint would otherwise be waiting inside it.
  useEffect(() => {
    if (!open) return;
    resetDraft();
    setMode(googleMapsApiKey ? "google" : "url");
  }, [googleMapsApiKey, open, resetDraft]);

  const close = useCallback(() => {
    if (saving) return;
    onClose();
  }, [onClose, saving]);

  // Callers pass an inline arrow for onClose, so `close` is a new function on
  // every render. The trap below must not list it as a dependency: the effect
  // would tear down and rebuild each render, and its cleanup — which restores
  // focus to whatever was focused before — would fight the focus it just set.
  const closeRef = useRef(close);
  closeRef.current = close;

  // The dialog owns its focus trap. On the trip page one shared effect served
  // both dialogs, but this one also opens from the timeline forms, where no
  // such effect exists.
  useEffect(() => {
    if (!open) return undefined;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function focusable() {
      if (!formRef.current) return [] as HTMLElement[];
      return Array.from(
        formRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.offsetParent !== null);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== "Tab") return;

      const elements = focusable();
      if (elements.length === 0) return;
      const first = elements[0];
      const last = elements[elements.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    // Directly, not in a rAF: the dialog is already committed by the time an
    // effect runs, and deferring a frame let the focus be lost to whatever the
    // reset effect's re-render did next.
    focusable()[0]?.focus();

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus();
    };
  }, [open]);

  const selectGooglePlace = useCallback((selection: GooglePlaceSelection) => {
    setGooglePlace(selection);
    setName(selection.name);
    setAddress(selection.address);
    setLatitude(normalizeCoordinate(selection.latitude, "latitude"));
    setLongitude(normalizeCoordinate(selection.longitude, "longitude"));
    setCategory(categoryForGoogleTypes(selection.types));
    setVerification(null);
    setError(null);
  }, []);

  function changeMode(next: PlaceEntryMode) {
    resetDraft();
    setMode(next);
  }

  async function verifyMapsUrl() {
    setVerifying(true);
    setError(null);
    try {
      const result = await authorizedRequest<MapsUrlVerification>(
        `/trips/${tripId}/places/verify-url/`,
        { method: "POST", body: JSON.stringify({ maps_url: mapsUrl }) },
      );
      setVerification(result);
      // Only fills what is still blank, so a correction is never overwritten.
      if (result.name && !name) setName(result.name);
      if (result.address && !address) setAddress(result.address);
      if (result.latitude && !latitude) setLatitude(result.latitude);
      if (result.longitude && !longitude) setLongitude(result.longitude);
    } catch (verifyError) {
      setVerification(null);
      setError(formatRequestError(verifyError, "Unable to verify this Maps URL."));
    } finally {
      setVerifying(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const coordinates = normalizeCoordinatePair(latitude, longitude);
      const placeInput: Record<string, string | string[]> = googlePlace
        ? {
            name,
            provider: "google",
            provider_place_id: googlePlace.id,
            provider_formatted_address: googlePlace.address,
            provider_locality_name: googlePlace.locality,
            provider_country_code: googlePlace.countryCode.toUpperCase(),
            provider_latitude: coordinates?.latitude ?? normalizeCoordinate(googlePlace.latitude, "latitude"),
            provider_longitude: coordinates?.longitude ?? normalizeCoordinate(googlePlace.longitude, "longitude"),
            provider_types: googlePlace.types,
          }
        : { name, provider: "custom" };

      if (!googlePlace && address) placeInput.address = address;
      if (!googlePlace && coordinates) {
        placeInput.latitude = coordinates.latitude;
        placeInput.longitude = coordinates.longitude;
      }

      // The endpoint returns the created trip place, so the caller can select
      // it straight away rather than refetching and hunting for it.
      const created = await authorizedRequest<TripPlace>(`/trips/${tripId}/places/`, {
        method: "POST",
        body: JSON.stringify({ category, place_input: placeInput, sequence }),
      });

      onCreated(created);
      resetDraft();
      onClose();
    } catch (saveError) {
      setError(formatRequestError(saveError, "Unable to save this place."));
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return null;
  }

  const showReviewFields = mode === "manual" || Boolean(googlePlace) || Boolean(verification);

  return (
    <Sheet
      footer={(
        <Button
          disabled={
            saving
            || !name.trim()
            || (mode === "google" && !googlePlace)
            || (mode === "url" && !verification)
          }
          icon={saving ? Save : Plus}
          type="submit"
          wide
        >
          {saving ? "Saving" : "Save place"}
        </Button>
      )}
      onClose={close}
      onSubmit={save}
      title="Add a place"
    >
      <p>Saved to this trip, so you can use it on anything you add.</p>
      <Segmented
        label="Where the place comes from"
        onChange={changeMode}
        options={[
          ...(googleMapsApiKey ? [{ value: "google" as const, label: "Google" }] : []),
          { value: "url" as const, label: "Maps link" },
          { value: "manual" as const, label: "By hand" },
        ]}
        value={mode}
      />

      {mode === "google" && googleMapsApiKey ? (
        <Field group label="Search Google">
          <GooglePlaceAutocomplete apiKey={googleMapsApiKey} onSelect={selectGooglePlace} />
        </Field>
      ) : null}

      {mode === "url" ? (
        <>
          <Field label="Maps link">
            <TextInput
              placeholder="https://maps.google.com/..."
              type="url"
              value={mapsUrl}
              onChange={(event) => {
                setMapsUrl(event.target.value);
                setVerification(null);
                setGooglePlace(null);
                setName("");
                setAddress("");
                setLatitude("");
                setLongitude("");
              }}
            />
          </Field>
          <Button disabled={!mapsUrl || verifying} icon={ScanSearch} onClick={verifyMapsUrl} variant="secondary">
            {verifying ? "Checking" : "Check the link"}
          </Button>
        </>
      ) : null}

      {verification ? (
        <FormMessage tone={verification.status === "coordinates" ? "success" : "error"}>{verification.message}</FormMessage>
      ) : null}

      {showReviewFields ? (
        <>
          <Field label="Name">
            <TextInput onChange={(event) => setName(event.target.value)} required value={name} />
          </Field>
          <Field label="Address">
            <TextInput onChange={(event) => setAddress(event.target.value)} value={address} />
          </Field>
          <Field label="Category">
            <SelectInput
              options={categoryOptions}
              value={category}
              onValueChange={(value) => setCategory(value as TripPlaceCategory)}
            />
          </Field>
          <Disclosure title="Coordinates">
            <FieldGrid>
              <Field label="Latitude">
                <TextInput inputMode="decimal" onChange={(event) => setLatitude(event.target.value)} value={latitude} />
              </Field>
              <Field label="Longitude">
                <TextInput inputMode="decimal" onChange={(event) => setLongitude(event.target.value)} value={longitude} />
              </Field>
            </FieldGrid>
          </Disclosure>
        </>
      ) : null}
      {error ? <FormMessage>{error}</FormMessage> : null}
    </Sheet>
  );
}
