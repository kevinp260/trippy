"use client";

import { Link2, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import type { TripPlace } from "../../types";
import { Control, Field, FormMessage, IconButton, Line, Lines, PlaceTile, TextInput } from "../kit";
import { useAuth } from "../layout/auth-provider";
import { formatRequestError } from "../trippy/common";
import { GOOGLE_KEY, type GooglePlaceSelection } from "../trippy/maps/google-places";
import { GoogleSuggestions } from "./google-search";
import { draftFromTripPlace, emptyEndpointDraft, type EndpointPlaceDraft } from "./place-draft";
import { PlaceDialog } from "./place-dialog";
import { saveGooglePlace } from "./save-place";
import styles from "./forms.module.css";

/** Where to look first: around the places the trip already has. */
function middleOf(tripPlaces: readonly TripPlace[]) {
  const at = tripPlaces
    .map(({ place }) => ({ lat: Number(place.effective_latitude ?? Number.NaN), lng: Number(place.effective_longitude ?? Number.NaN) }))
    .find(({ lat, lng }) => Number.isFinite(lat) && Number.isFinite(lng));
  return at ?? null;
}

/**
 * Where something is, in one field: type, and pick from the trip's own places
 * or from Google. What was typed counts as it is, so nothing has to be picked.
 */
export function PlaceField({ label, placeholder = "Name or address", tripId, tripPlaces, value, onChange, onPlaceCreated }: {
  label: string;
  placeholder?: string;
  tripId: string;
  tripPlaces: TripPlace[];
  value: EndpointPlaceDraft;
  onChange: (value: EndpointPlaceDraft) => void;
  /** Lets the parent add a new place to the list every field looks through. */
  onPlaceCreated?: (place: TripPlace) => void;
}) {
  const { authorizedRequest } = useAuth();
  const [open, setOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [askGoogle, setAskGoogle] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const near = useMemo(() => middleOf(tripPlaces), [tripPlaces]);

  const chosen = value.placeId ? tripPlaces.find((entry) => entry.place.id === value.placeId) ?? null : null;
  const query = value.name.trim().toLowerCase();
  const saved = useMemo(() => (query ? tripPlaces.filter(({ label: own, place, category }) => (
    [own, place.name, place.effective_address, place.effective_locality_name, category].filter(Boolean).join(" ").toLowerCase().includes(query)
  )).slice(0, 5) : []), [query, tripPlaces]);

  // Moving on to another field puts the list away, and keeps what was typed.
  useEffect(() => {
    if (!open) return undefined;
    const away = (event: FocusEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("focusin", away);
    return () => document.removeEventListener("focusin", away);
  }, [open]);

  function choose(place: TripPlace) {
    setOpen(false);
    setError(null);
    onChange(draftFromTripPlace(place));
  }

  async function keep(selection: GooglePlaceSelection) {
    setSaving(true);
    try {
      const place = await saveGooglePlace(authorizedRequest, tripId, selection, tripPlaces.length);
      onPlaceCreated?.(place);
      choose(place);
    } catch (saveError) {
      setError(formatRequestError(saveError, "Unable to save this place."));
    } finally {
      setSaving(false);
    }
  }

  if (chosen) {
    return (
      <Field fullWidth group label={label}>
        <Control className={styles.chosen}>
          <PlaceTile category={chosen.category} />
          <span className={styles.chosenName}>
            <strong>{chosen.label || chosen.place.name}</strong>
            <small>{chosen.place.effective_address || chosen.place.effective_locality_name}</small>
          </span>
          <IconButton icon={X} label={`Change ${label.toLowerCase()}`} onClick={() => onChange(emptyEndpointDraft())} tone="ghost" />
        </Control>
      </Field>
    );
  }

  // Google hears what is typed only once somebody asks it to (Privacy Policy, 7).
  const google = Boolean(GOOGLE_KEY) && askGoogle;
  return (
    <div
      className={styles.full}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        event.stopPropagation();
        setOpen(false);
      }}
      ref={box}
    >
      <Field label={label}>
        <TextInput
          autoComplete="off"
          onChange={(event) => { setOpen(true); setError(null); onChange(emptyEndpointDraft({ name: event.target.value })); }}
          onFocus={() => { if (query && !value.mapsUrl) setOpen(true); }}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || !open || !query) return;
            event.preventDefault();
            if (saved.length) choose(saved[0]);
            else if (GOOGLE_KEY) setAskGoogle(true);
          }}
          placeholder={placeholder}
          value={value.name}
        />
      </Field>
      {open && query ? (
        <div aria-busy={saving} className={styles.found}>
          <Lines>
            {saved.map((entry) => (
              <Line
                key={entry.id}
                leading={<PlaceTile category={entry.category} />}
                meta={entry.place.effective_address || entry.place.effective_locality_name || undefined}
                onOpen={() => choose(entry)}
                title={entry.label || entry.place.name}
              />
            ))}
            {google ? <GoogleSuggestions near={near} onPick={(place) => void keep(place)} query={value.name} /> : null}
            {GOOGLE_KEY && !google ? <Line icon={Search} onOpen={() => setAskGoogle(true)} title="Look on Google Maps" /> : null}
            <Line icon={Link2} onOpen={() => setDialogOpen(true)} title="Use a map link or enter it by hand" />
          </Lines>
        </div>
      ) : null}
      {error ? <FormMessage>{error}</FormMessage> : null}
      <PlaceDialog
        initialName={value.name}
        onClose={() => setDialogOpen(false)}
        onCreated={(created) => { onPlaceCreated?.(created); choose(created); }}
        open={dialogOpen}
        sequence={tripPlaces.length}
        tripId={tripId}
      />
    </div>
  );
}
