"use client";

import { Search } from "lucide-react";
import { useEffect, useState } from "react";

import { GOOGLE_KEY, suggestPlaces, type GooglePlaceSelection, type GoogleSuggestion } from "../trippy/maps/google-places";
import { Line, Lines, Note, PlaceTile, SearchInput } from "../kit";

/**
 * What Google suggests for a few typed letters, as lines to pick from. Waits
 * for a pause in the typing, and says nothing when it cannot be reached: the
 * typed name still counts by itself.
 */
export function GoogleSuggestions({ query, cities, near, onPick }: {
  query: string;
  cities?: boolean;
  near?: { lat: number; lng: number } | null;
  onPick: (place: GooglePlaceSelection) => void;
}) {
  const [found, setFound] = useState<GoogleSuggestion[]>([]);
  const [failed, setFailed] = useState(false);
  const wanted = query.trim();
  const [lat, lng] = [near?.lat, near?.lng];

  useEffect(() => {
    if (!GOOGLE_KEY || wanted.length < 3) {
      setFound([]);
      return undefined;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      suggestPlaces(wanted, { cities, near: lat !== undefined && lng !== undefined ? { lat, lng } : null })
        .then((next) => { if (!cancelled) setFound(next); })
        .catch(() => { if (!cancelled) setFound([]); });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [cities, lat, lng, wanted]);

  if (failed) return <Note>Google could not open this place. The name you typed still counts.</Note>;
  if (!found.length) return null;
  return (
    <>
      {found.map((suggestion) => (
        <Line
          key={suggestion.id}
          leading={<PlaceTile category="other" />}
          meta={suggestion.detail || undefined}
          onOpen={() => { suggestion.pick().then(onPick).catch(() => setFailed(true)); }}
          title={suggestion.name}
        />
      ))}
      <Note>Suggestions from Google Maps</Note>
    </>
  );
}

/**
 * Google by itself, for a place that is added on its own. With `ask` it first
 * waits to be asked, because the text can also stay a plain name.
 */
export function GoogleSearch({ label, placeholder, cities, initial = "", ask = false, onPick, onText }: {
  label: string;
  placeholder?: string;
  cities?: boolean;
  initial?: string;
  ask?: boolean;
  onPick: (place: GooglePlaceSelection) => void;
  /** What is typed, which counts until something is picked. */
  onText?: (text: string) => void;
}) {
  const [query, setQuery] = useState(initial);
  const [asked, setAsked] = useState(!ask);
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <div>
      <SearchInput
        aria-label={label}
        autoComplete="off"
        onChange={(event) => { setPicked(null); setQuery(event.target.value); onText?.(event.target.value); }}
        onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); setAsked(true); } }}
        placeholder={placeholder}
        value={picked ?? query}
      />
      {picked ? null : (
        <Lines>
          {asked
            ? <GoogleSuggestions cities={cities} onPick={(place) => { setPicked(place.name); onPick(place); }} query={query} />
            : query.trim() ? <Line icon={Search} meta="Puts it on the globe" onOpen={() => setAsked(true)} title="Look on Google Maps" /> : null}
        </Lines>
      )}
    </div>
  );
}
