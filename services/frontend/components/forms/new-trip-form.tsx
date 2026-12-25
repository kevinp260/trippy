"use client";

import { useState, type FormEvent } from "react";

import { currencyForCountry } from "../../lib/country-currency";
import { getCurrentTimezone } from "../../lib/timezones";
import type { Trip } from "../../types";
import { DateInput, Field, FormMessage, FormStack, Note, TextInput } from "../kit";
import { useAuth } from "../layout/auth-provider";
import { formatRequestError } from "../trippy/common";
import { GOOGLE_KEY, type GooglePlaceSelection } from "../trippy/maps/google-places";
import { GoogleSearch } from "./google-search";
import { saveGooglePlace } from "./save-place";

/** "Rome in March": what a trip is called until somebody says otherwise. */
function nameFor(place: string, start: string) {
  if (!place) return "";
  if (!start) return place;
  return `${place} in ${new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" }).format(new Date(`${start}T00:00:00Z`))}`;
}

/**
 * A trip from where and when. The place gives the rest: the trip's first stop
 * on the globe, its name, its time zone and its currency. All of it can be
 * changed in the trip's own settings.
 */
export function NewTripForm({ id, onBusyChange, onCreated }: { id: string; onBusyChange?: (busy: boolean) => void; onCreated: (trip: Trip) => void }) {
  const { authorizedRequest } = useAuth();
  const [typed, setTyped] = useState("");
  const [place, setPlace] = useState<GooglePlaceSelection | null>(null);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  // Null until it is changed by hand: it follows the place and the month.
  const [ownName, setOwnName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const where = place ? place.locality || place.name : typed.trim();
  const name = ownName ?? nameFor(where, start);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      setError("Say where you are going, or give the trip a name.");
      return;
    }
    if (start && end && end < start) {
      setError("The trip ends before it starts.");
      return;
    }
    onBusyChange?.(true);
    setError(null);
    try {
      const trip = await authorizedRequest<Trip>("/trips/", {
        method: "POST",
        body: JSON.stringify({
          title: name.trim(),
          description: null,
          start_date: start || null,
          end_date: end || start || null,
          main_location: where || null,
          timezone: getCurrentTimezone() || "UTC",
          currency: (place && currencyForCountry(place.countryCode)) || "EUR",
        }),
      });
      if (place) await settle(trip.id, place);
      onCreated(trip);
    } catch (createError) {
      setError(formatRequestError(createError, "Unable to create this trip."));
    } finally {
      onBusyChange?.(false);
    }
  }

  /** The trip exists from here on, so what fails now is left for its settings. */
  async function settle(tripId: string, selection: GooglePlaceSelection) {
    try {
      const saved = await saveGooglePlace(authorizedRequest, tripId, selection, 0);
      const zone = saved.place.timezone;
      await Promise.all([
        authorizedRequest(`/trips/${tripId}/destinations/`, {
          method: "POST",
          body: JSON.stringify({ place_id: saved.place.id, label: where, country_code: selection.countryCode, sequence: 0, source: "place" }),
        }),
        zone ? authorizedRequest(`/trips/${tripId}/`, { method: "PATCH", body: JSON.stringify({ timezone: zone }) }) : null,
      ]);
    } catch {
      // The trip opens without its place on the globe.
    }
  }

  return (
    <FormStack id={id} onSubmit={submit}>
      <Field group label="Where">
        {GOOGLE_KEY
          ? <GoogleSearch ask cities label="Where" onPick={setPlace} onText={(text) => { setPlace(null); setTyped(text); }} placeholder="City or country" />
          : <TextInput aria-label="Where" autoComplete="off" onChange={(event) => setTyped(event.target.value)} placeholder="City or country" value={typed} />}
      </Field>
      <Field group label="From">
        <DateInput onChange={(value) => { setStart(value); if (value && end && end < value) setEnd(value); }} value={start} />
      </Field>
      <Field group label="To">
        <DateInput near={start || undefined} onChange={setEnd} value={end} />
      </Field>
      {where || ownName !== null ? (
        <Field label="Name">
          <TextInput maxLength={255} onChange={(event) => setOwnName(event.target.value)} value={name} />
        </Field>
      ) : null}
      {error ? <FormMessage>{error}</FormMessage> : <Note>No dates yet is fine. The time zone and currency come from the place, and all of it can be changed later.</Note>}
    </FormStack>
  );
}
