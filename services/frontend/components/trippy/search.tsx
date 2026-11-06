"use client";

import { ArrowLeft, Luggage, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { DISPLAY_LOCALE } from "../../lib/formatters";
import type { TripSearchResponse, TripSearchResult } from "../../types";
import { useAuth } from "../layout/auth-provider";
import styles from "./search.module.css";
import { TravelIcon } from "./travel-components";

const MATCH_LABELS: Record<TripSearchResult["matched_field"], string | null> = {
  reference: "Reference",
  provider: "Provider",
  place: "Place",
  // A title match is the title itself; repeating it says nothing.
  title: null,
};

function when(value: string | null) {
  if (!value) return null;
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, { weekday: "short", day: "numeric", month: "short" }).format(new Date(value));
}

function tripDates(start: string | null, end: string | null) {
  const format = (value: string) => new Intl.DateTimeFormat(DISPLAY_LOCALE, { day: "numeric", month: "short", year: "numeric" })
    .format(new Date(`${value}T12:00:00`));
  if (start && end) return `${format(start)} – ${format(end)}`;
  if (start || end) return format((start ?? end) as string);
  return "Open dates";
}

type Option = { key: string; href: string; kind: "trip" | "booking"; group: number };

/**
 * Searches every trip the reader can open, down to the bookings inside them:
 * titles, booking references, providers and places (`GET /trips/search/`).
 * Results come grouped by trip, and a booking opens its own page directly.
 *
 * `bar` is the top bar's box; `sheet` is the same search over the page on a
 * phone, where the top bar is hidden.
 */
export function BookingSearch({ variant = "bar", onClose }: { variant?: "bar" | "sheet"; onClose?: () => void }) {
  const router = useRouter();
  const { authorizedRequest, isAuthenticated } = useAuth();
  const [query, setQuery] = useState("");
  const [data, setData] = useState<TripSearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(variant === "sheet");
  // -1 until the arrow keys move it: then the highlight sits on the best
  // match, which is what Enter opens.
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  useEffect(() => {
    if (variant === "sheet") inputRef.current?.focus();
  }, [variant]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!isAuthenticated || trimmed.length < 2) {
      setData(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(() => {
      void authorizedRequest<TripSearchResponse>(`/trips/search/?q=${encodeURIComponent(trimmed)}`)
        .then((response) => {
          if (!cancelled) {
            setData(response);
            setActive(-1);
          }
        })
        .catch(() => {
          if (!cancelled) setData(null);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [authorizedRequest, isAuthenticated, query]);

  // One flat list of everything selectable, in screen order, for the keyboard.
  const options = useMemo<Option[]>(() => {
    if (!data) return [];
    return data.groups.flatMap((group, index) => [
      { key: `trip-${group.trip.id}`, href: `/trips/${group.trip.id}`, kind: "trip" as const, group: index },
      ...group.results.map((result) => ({
        key: `booking-${result.plan_id ?? result.item_id}`,
        href: result.item_id ? `/trips/${group.trip.id}/timeline/${result.item_id}` : `/trips/${group.trip.id}`,
        kind: "booking" as const,
        group: index,
      })),
    ]);
  }, [data]);

  // Enter opens the best match: the first booking if there is one, else the trip.
  const defaultIndex = Math.max(0, options.findIndex((option) => option.kind === "booking"));

  function go(option: Option | undefined) {
    if (!option) return;
    setOpen(false);
    setQuery("");
    onClose?.();
    window.dispatchEvent(new Event("trippy:navigation-start"));
    router.push(option.href);
  }

  const showResults = open && query.trim().length >= 2;
  const activeIndex = options.length ? Math.min(active < 0 ? defaultIndex : active, options.length - 1) : -1;
  const optionId = (index: number) => `${listId}-option-${index}`;
  let counter = -1;

  return (
    <div
      className={variant === "sheet" ? styles.sheet : styles.bar}
      onBlur={variant === "bar" ? () => window.setTimeout(() => setOpen(false), 120) : undefined}
    >
      <div className={styles.field}>
        {variant === "sheet" ? (
          <button aria-label="Close search" className={styles.close} onClick={onClose} type="button">
            <ArrowLeft aria-hidden="true" size={20} />
          </button>
        ) : null}
        <label className={styles.label}>
          <Search aria-hidden="true" size={18} />
          <span className={styles.visuallyHidden}>Search trips and bookings</span>
          <input
            aria-activedescendant={showResults && activeIndex >= 0 ? optionId(activeIndex) : undefined}
            aria-autocomplete="list"
            aria-controls={listId}
            aria-expanded={showResults}
            className={styles.input}
            enterKeyHint="search"
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
              setActive(-1);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                if (variant === "sheet") onClose?.();
                setOpen(false);
              }
              if (event.key === "ArrowDown" && options.length) {
                event.preventDefault();
                setActive((activeIndex + 1) % options.length);
              }
              if (event.key === "ArrowUp" && options.length) {
                event.preventDefault();
                setActive((activeIndex - 1 + options.length) % options.length);
              }
              if (event.key === "Enter" && options.length) {
                event.preventDefault();
                go(options[activeIndex]);
              }
            }}
            placeholder="Search trips, references, places"
            ref={inputRef}
            role="combobox"
            type="search"
            value={query}
          />
        </label>
      </div>

      {showResults ? (
        <div className={styles.results} id={listId} role="listbox" aria-label="Search results">
          {loading && !data ? <p className={styles.state}>Searching</p> : null}
          {data && !data.groups.length ? (
            <p className={styles.state}>Nothing matches “{data.query}” in your trips.</p>
          ) : null}
          {data?.groups.map((group) => {
            counter += 1;
            const tripIndex = counter;
            return (
              <div className={styles.group} key={group.trip.id} role="group" aria-label={group.trip.title}>
                <button
                  aria-selected={activeIndex === tripIndex}
                  className={`${styles.option} ${styles.tripOption}`}
                  id={optionId(tripIndex)}
                  onClick={() => go(options[tripIndex])}
                  onMouseDown={(event) => event.preventDefault()}
                  role="option"
                  type="button"
                >
                  <span className={styles.tripIcon}><Luggage aria-hidden="true" size={16} /></span>
                  <span className={styles.text}>
                    <strong>{group.trip.title}</strong>
                    <small>{[group.trip.main_location, tripDates(group.trip.start_date, group.trip.end_date)].filter(Boolean).join(" · ")}</small>
                  </span>
                </button>
                {group.results.map((result) => {
                  counter += 1;
                  const index = counter;
                  const label = MATCH_LABELS[result.matched_field];
                  return (
                    <button
                      aria-selected={activeIndex === index}
                      className={styles.option}
                      id={optionId(index)}
                      key={`${result.plan_id ?? result.item_id}`}
                      onClick={() => go(options[index])}
                      onMouseDown={(event) => event.preventDefault()}
                      role="option"
                      type="button"
                    >
                      <TravelIcon size="compact" type={result.type} />
                      <span className={styles.text}>
                        <strong>{result.title}</strong>
                        <small>
                          {label ? <><span className={styles.match}>{label}</span> {result.matched_value}</> : null}
                          {label && result.at ? " · " : null}
                          {when(result.at)}
                        </small>
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}
          {data?.truncated ? <p className={styles.state}>More matches than shown. Add a word to narrow it.</p> : null}
        </div>
      ) : null}
    </div>
  );
}
