"use client";

import { Plus, Save, ScanSearch, X } from "lucide-react";
import type { FormEvent } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { normalizeCoordinate, normalizeCoordinatePair } from "../../lib/coordinates";
import { categoryForGoogleTypes, placeCategories } from "../../lib/place-categories";
import type { MapsUrlVerification, TripPlace, TripPlaceCategory } from "../../types";
import { useAuth } from "../layout/auth-provider";
import { SelectInput, type SelectOption } from "./field-controls";
import { formatRequestError } from "../trippy/common";
import type { GooglePlaceSelection } from "../trippy/maps/google-place-autocomplete";
import { GooglePlaceAutocomplete } from "../trippy/maps/google-place-autocomplete";
import styles from "../trippy/styles.module.css";
import { Button } from "../trippy/ui";

/**
 * Adds a place to a trip's library, from Google, a Maps URL, or by hand.
 *
 * Lifted out of the trip page so the timeline forms can use it too. That is the
 * point of the extraction: a leg used to carry its own inline Google search and
 * a manual-entry block, which meant two ways to describe a place and only one
 * of them produced something reusable. Now both pages create places the same
 * way, and every place created is saved to the trip.
 *
 * Styling comes from the trip page's CSS module rather than the global form
 * classes used elsewhere in this directory: the markup is shared with the
 * destination dialog that stayed behind, and duplicating those rules into
 * globals would leave two copies to keep in step.
 */

type PlaceEntryMode = "google" | "url" | "manual";

function EntryModeSwitch({
  label,
  modes,
  onChange,
  value,
}: {
  label: string;
  modes: ReadonlyArray<{ value: PlaceEntryMode; label: string }>;
  onChange: (value: PlaceEntryMode) => void;
  value: PlaceEntryMode;
}) {
  return (
    <div aria-label={label} className={styles.entryModeSwitch} role="radiogroup">
      {modes.map((mode) => (
        <button
          aria-checked={value === mode.value}
          key={mode.value}
          onClick={() => onChange(mode.value)}
          role="radio"
          type="button"
        >
          {mode.label}
        </button>
      ))}
    </div>
  );
}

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
    // A portal moves the DOM but not the React tree, and React bubbles events
    // along the tree it built. Without this the submit reaches the timeline
    // form this dialog was declared inside, and saves a timeline item.
    event.stopPropagation();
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

  if (!open || typeof document === "undefined") {
    return null;
  }

  const showReviewFields = mode === "manual" || Boolean(googlePlace) || Boolean(verification);

  // Rendered into the body, not in place. Endpoint fields live inside the
  // timeline form, and a <form> cannot legally contain another one: the browser
  // drops the inner element, so "Save place" submitted the timeline form
  // instead and reset it. A portal also lifts the overlay out of whatever
  // stacking context it was declared in.
  return createPortal(
    <div
      className={`${styles.v2ModalOverlay} ${styles.entryDialogOverlay}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <form
        ref={formRef}
        aria-label="Add saved place"
        aria-modal="true"
        className={`${styles.v2Modal} ${styles.entryDialog} ${styles.integrationForm}`}
        data-entry-dialog="open"
        role="dialog"
        onSubmit={save}
      >
        <div className={styles.entryDialogHeader}>
          <div>
            <span className={styles.eyebrow}>Place library</span>
            <h2>Add saved place</h2>
            <p>Save an exact point so it can be reused by timeline items.</p>
          </div>
          <button
            aria-label="Close add saved place"
            className={styles.dialogCloseButton}
            onClick={close}
            type="button"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </div>

        <EntryModeSwitch
          label="Saved place source"
          modes={[
            ...(googleMapsApiKey ? [{ value: "google" as const, label: "Google" }] : []),
            { value: "url" as const, label: "Maps URL" },
            { value: "manual" as const, label: "Manual" },
          ]}
          onChange={changeMode}
          value={mode}
        />

        <div className={styles.entryDialogBody}>
          {mode === "google" && googleMapsApiKey ? (
            <div className={styles.googlePlaceField}>
              <span>Search Google Places</span>
              <GooglePlaceAutocomplete apiKey={googleMapsApiKey} onSelect={selectGooglePlace} />
            </div>
          ) : null}

          {mode === "url" ? (
            <label>
              <span>Maps URL</span>
              <div className={styles.mapUrlField}>
                <input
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
                <Button
                  disabled={!mapsUrl || verifying}
                  icon={ScanSearch}
                  onClick={verifyMapsUrl}
                  type="button"
                  variant="secondary"
                >
                  {verifying ? "Checking" : "Verify"}
                </Button>
              </div>
            </label>
          ) : null}

          {verification ? (
            <p
              className={
                verification.status === "coordinates"
                  ? styles.verificationSuccess
                  : styles.verificationNotice
              }
            >
              {verification.message}
            </p>
          ) : null}

          {showReviewFields ? (
            <div className={styles.entryReviewFields}>
              <label>
                <span>Name</span>
                <input onChange={(event) => setName(event.target.value)} required value={name} />
              </label>
              <label>
                <span>Address</span>
                <input onChange={(event) => setAddress(event.target.value)} value={address} />
              </label>
              <label>
                <span>Category</span>
                <SelectInput
                  ariaLabel="Category"
                  options={categoryOptions}
                  value={category}
                  onValueChange={(value) => setCategory(value as TripPlaceCategory)}
                />
              </label>
              <details className={styles.advancedPlaceFields}>
                <summary>Coordinates</summary>
                <div className={styles.coordinateFields}>
                  <label>
                    <span>Latitude</span>
                    <input
                      inputMode="decimal"
                      onChange={(event) => setLatitude(event.target.value)}
                      value={latitude}
                    />
                  </label>
                  <label>
                    <span>Longitude</span>
                    <input
                      inputMode="decimal"
                      onChange={(event) => setLongitude(event.target.value)}
                      value={longitude}
                    />
                  </label>
                </div>
              </details>
            </div>
          ) : null}
        </div>

        {error ? <p className={styles.formError}>{error}</p> : null}

        <div className={styles.entryDialogActions}>
          <Button disabled={saving} onClick={close} type="button" variant="secondary">
            Cancel
          </Button>
          <Button
            disabled={
              saving
              || !name.trim()
              || (mode === "google" && !googlePlace)
              || (mode === "url" && !verification)
            }
            icon={saving ? Save : Plus}
            type="submit"
          >
            {saving ? "Saving" : "Save place"}
          </Button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
