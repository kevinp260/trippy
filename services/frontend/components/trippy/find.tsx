"use client";

import { Luggage, Ticket } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, type ComponentProps } from "react";

import { DISPLAY_LOCALE } from "../../lib/formatters";
import { tripCover } from "../../lib/media-url";
import { sheetHref } from "../../lib/sheet-url";
import type { GlobeTrip, TripSearchResponse, TripSearchResult } from "../../types";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { PageHeading } from "../layout/page-heading";
import { Shell } from "../layout/shell";
import styles from "./find.module.css";
import { CopyIcon, IconLink, Narrow, MapThumb, Note, SearchInput, TypeTile } from "../kit";
import { ComingTickets, matches, useComingTickets } from "./coming-tickets";
import { globeTripsToMapTrips, tripDateRange, tripStatus } from "./data";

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

const NOWHERE: [] = [];

function TripPicture({ trip, places }: { trip?: GlobeTrip; places: ComponentProps<typeof MapThumb>["places"] }) {
  return <MapThumb here={Boolean(trip && tripStatus(trip) === "Current")} icon={Luggage} image={trip ? tripCover(trip, "small") : null} places={places} />;
}

type Option = { key: string; href: string; kind: "trip" | "booking"; group: number };

/**
 * Finds a booking or a trip: titles, references, providers and places
 * (`GET /trips/search/`). Results come grouped by trip, and a booking opens
 * over its trip.
 */
export function Find() {
  const router = useRouter();
  const { authorizedRequest, isAuthenticated } = useAuth();
  const [query, setQuery] = useState("");
  const [data, setData] = useState<TripSearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  // The search needs the server. Without it, what is on this device still counts.
  const [unreachable, setUnreachable] = useState(false);
  const { groups: coming, ticketOf, ready, error, retry, trips } = useComingTickets();
  // The same small map a trip has in the list of trips.
  const pictures = useMemo(() => new Map(globeTripsToMapTrips(trips).map((trip) => [trip.id, trip.destinations.flatMap(({ coordinates }) => (
    coordinates ? [{ longitude: coordinates[0], latitude: coordinates[1] }] : []
  ))])), [trips]);
  // -1 until the arrow keys move it: then the highlight sits on the best
  // match, which is what Enter opens.
  const [active, setActive] = useState(-1);
  const fieldRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  // Ready to type where there is a keyboard. On a phone it would cover the page.
  useEffect(() => {
    if (window.matchMedia("(hover: hover)").matches) fieldRef.current?.querySelector("input")?.focus();
  }, []);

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
            setUnreachable(false);
            setActive(-1);
          }
        })
        .catch(() => {
          if (cancelled) return;
          setData(null);
          setUnreachable(true);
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
        href: result.item_id ? sheetHref(`/trips/${group.trip.id}`, { item: result.item_id }) : `/trips/${group.trip.id}`,
        kind: "booking" as const,
        group: index,
      })),
    ]);
  }, [data]);

  // Enter opens the best match: the first booking if there is one, else the trip.
  const defaultIndex = Math.max(0, options.findIndex((option) => option.kind === "booking"));

  function go(option: Option | undefined) {
    if (!option) return;
    window.dispatchEvent(new Event("trippy:navigation-start"));
    router.push(option.href);
  }

  const showResults = query.trim().length >= 2;
  const activeIndex = options.length ? Math.min(active < 0 ? defaultIndex : active, options.length - 1) : -1;
  const optionId = (index: number) => `${listId}-option-${index}`;
  let counter = -1;

  return (
    <AuthGuard>
      <Shell busy={loading}>
        <PageHeading title="Find" />
        <Narrow>
        <div className={styles.field} ref={fieldRef}>
          <SearchInput
            aria-label="Search trips and bookings"
            aria-activedescendant={showResults && activeIndex >= 0 ? optionId(activeIndex) : undefined}
            aria-autocomplete="list"
            aria-controls={listId}
            aria-expanded={showResults}
            enterKeyHint="search"
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(-1);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") setQuery("");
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
            placeholder="Trip, place or reference"
            role="combobox"
            type="search"
            value={query}
          />
        </div>

      {showResults ? null : <ComingTickets error={error} groups={coming} onRetry={retry} ready={ready} />}
      {showResults && unreachable && !data ? (
        <>
          <Note>Only the trips kept on this device can be searched without a connection.</Note>
          <ComingTickets groups={coming.map((group) => ({ ...group, tickets: group.tickets.filter((ticket) => matches(ticket, query)) }))} ready={ready} />
        </>
      ) : null}
      {showResults && !(unreachable && !data) ? (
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
                  className={styles.option}
                  id={optionId(tripIndex)}
                  onClick={() => go(options[tripIndex])}
                  onMouseDown={(event) => event.preventDefault()}
                  role="option"
                  type="button"
                >
                  <TripPicture places={pictures.get(group.trip.id) ?? NOWHERE} trip={trips.find((trip) => trip.id === group.trip.id)} />
                  <span className={styles.text}>
                    <strong>{group.trip.title}</strong>
                    <small>{[group.trip.main_location, tripDateRange(group.trip)].filter(Boolean).join(" · ")}</small>
                  </span>
                </button>
                {group.results.map((result) => {
                  counter += 1;
                  const index = counter;
                  const label = MATCH_LABELS[result.matched_field];
                  const ticket = ticketOf(result.plan_id);
                  return (
                    <div className={styles.row} key={`${result.plan_id ?? result.item_id}`} role="presentation">
                    <button
                      aria-selected={activeIndex === index}
                      className={styles.option}
                      id={optionId(index)}
                      onClick={() => go(options[index])}
                      onMouseDown={(event) => event.preventDefault()}
                      role="option"
                      type="button"
                    >
                      <TypeTile size="small" type={result.type} />
                      <span className={styles.text}>
                        <strong>{result.title}</strong>
                        <small>
                          {label ? <><span className={styles.match}>{label}</span> {result.matched_value}</> : null}
                          {label && result.at ? " · " : null}
                          {when(result.at)}
                        </small>
                      </span>
                    </button>
                    {ticket ? <IconLink href={ticket} icon={Ticket} label={`Ticket, ${result.title}`} newTab />
                      : result.matched_field === "reference" && result.matched_value ? <CopyIcon label={`Copy ${result.matched_value}`} value={result.matched_value} /> : null}
                    </div>
                  );
                })}
              </div>
            );
          })}
          {data?.truncated ? <p className={styles.state}>More matches than shown. Add a word to narrow it.</p> : null}
        </div>
      ) : null}
        </Narrow>
      </Shell>
    </AuthGuard>
  );
}
