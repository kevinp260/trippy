"use client";

import { ArrowRight, MapPin, Plus, Search, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import type { GlobeResponse, GlobeTrip } from "../../types";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import styles from "./styles.module.css";
import { chooseCurrentTrip, tripDateRange, tripLocationSummary, tripStatus } from "./data";
import { formatRequestError, PageHeading, RequestSurface } from "./common";
import { Badge, Button, LinkButton, Shell } from "./ui";

// "Draft" is what tripStatus() calls a trip with neither date, and it renders
// as a badge. A mobile-layout commit dropped the chip and left the badge, so
// those trips could be labelled but never isolated.
const statusOptions = ["All", "Current", "Upcoming", "Draft", "Completed"] as const;

function matchesTrip(trip: GlobeTrip, query: string) {
  const searchText = [
    trip.title,
    trip.main_location,
    ...trip.destinations.flatMap((destination) => [destination.label, destination.country_code]),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return searchText.includes(query);
}

function countLabel(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function isOpenTrip(trip: GlobeTrip) {
  return tripStatus(trip) !== "Completed";
}

/** The same tones the globe's trip list uses. */
function statusTone(trip: GlobeTrip): "neutral" | "info" | "success" {
  const status = tripStatus(trip);
  if (status === "Current") return "info";
  if (status === "Upcoming") return "success";
  return "neutral";
}

export function Trips() {
  const { authorizedRequest, isAuthenticated, ready } = useAuth();
  const [trips, setTrips] = useState<GlobeTrip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<(typeof statusOptions)[number]>("All");

  const loadTrips = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await authorizedRequest<GlobeResponse>("/trips/globe/");
      setTrips(response.trips);
    } catch (loadError) {
      setError(formatRequestError(loadError, "Unable to load trips."));
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest]);

  useEffect(() => {
    if (ready && isAuthenticated) void loadTrips();
  }, [isAuthenticated, loadTrips, ready]);

  const filtering = query.trim() !== "" || status !== "All";

  /** Which filter is hiding everything, so the panel can name it. */
  const filterSummary = (() => {
    const search = query.trim();
    if (search && status !== "All") {
      return `Nothing matches "${search}" in ${status.toLowerCase()} trips.`;
    }
    if (search) return `Nothing matches "${search}".`;
    return `You have no ${status.toLowerCase()} trips.`;
  })();

  function clearFilters() {
    setQuery("");
    setStatus("All");
  }

  const filteredTrips = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return trips.filter((trip) => {
      if (status !== "All" && tripStatus(trip) !== status) return false;
      return !normalizedQuery || matchesTrip(trip, normalizedQuery);
    });
  }, [query, status, trips]);

  return (
    <AuthGuard>
      {/* The library already holds the trips, so Memories can link straight to
          one rather than sending the reader through /memories to fetch them again. */}
      <Shell busy={loading} navTripId={chooseCurrentTrip(trips)?.id}>
        <PageHeading
          pageActions={[{ id: "new-trip", label: "New trip", icon: Plus, href: "/trips/new", variant: "primary", primary: true }]}
          copy="Everywhere you're going, and everywhere you've been."
          title="Trips"
        />

        {!loading && error ? <RequestSurface error={error} noun="trips" onRetry={loadTrips} state="error" /> : null}
        {!loading && !error ? (
          <>
            <section className={styles.libraryToolbar} aria-label="Trip library filters">
              {/* `display: contents` at wide sizes, so the toolbar still lays
                  out as search on the left and filters on the right. On a phone
                  it becomes the positioning context for the count. */}
              <div className={styles.librarySearchRow}>
                <label className={styles.librarySearch}>
                  <Search aria-hidden="true" size={17} />
                  {/* Filters this list only. Searching inside bookings is the
                      top bar's job (the header's search button on a phone). */}
                  <span className={styles.visuallyHidden}>Filter trips</span>
                  <input
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Filter trips by name or destination"
                    value={query}
                  />
                </label>
                {/* Beside the field rather than inside the label: inside, it
                    would join the input's accessible name. Five chips need the
                    whole of the row below, which is why it lives here. */}
                <span aria-live="polite" className={styles.libraryCount}>
                  {filteredTrips.length} of {trips.length}
                </span>
              </div>
              <div className={styles.libraryFilters} role="group" aria-label="Trip status">
                {statusOptions.map((option) => (
                  <button
                    aria-pressed={status === option}
                    key={option}
                    onClick={() => setStatus(option)}
                    type="button"
                  >
                    {option}
                  </button>
                ))}
              </div>
            </section>

            <section className={styles.contentSection}>
              <div className={styles.sectionHeading}>
                <div><h2>Your journeys</h2></div>
                <span>{filteredTrips.length} of {trips.length}</span>
              </div>
              {filteredTrips.length ? (
                <div className={styles.tripList}>
                  {filteredTrips.map((trip) => (
                    <Link className={`${styles.tripRow} ${styles.libraryTripRow}`} href={`/trips/${trip.id}`} key={trip.id}>
                      <span className={styles.tripIcon}><MapPin aria-hidden="true" size={18} /></span>
                      <span className={styles.tripRowCopy}>
                        <strong>{trip.title}</strong>
                        <span>{tripLocationSummary(trip)}</span>
                      </span>
                      <span className={styles.tripRowMeta}>
                        <strong>{tripDateRange(trip)}</strong>
                        <span>{countLabel(trip.destinations.length, "destination")} · {countLabel(trip.items_count ?? 0, "item")}</span>
                      </span>
                      {/* A phone has room for one badge, so it keeps the two that
                          help you pick a trip and drops "Completed". */}
                      <span className={styles.libraryRowEnd} data-quiet={isOpenTrip(trip) ? undefined : "true"}>
                        <Badge tone={statusTone(trip)}>{tripStatus(trip)}</Badge>
                        <ArrowRight aria-hidden="true" size={18} />
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                /* Two different empty pages that used to share one answer.
                   A filter that matched nothing offered "Back to trips" from
                   the trips page, which did nothing at all; having no trips
                   offered "Back to trip setup", which is not somewhere anybody
                   had been. What is useful in each case is the thing that
                   changes the state you are looking at. */
                filtering ? (
                  <RequestSurface
                    action={
                      <Button icon={X} onClick={clearFilters} variant="secondary">
                        {query.trim() && status === "All" ? "Clear search" : "Clear filters"}
                      </Button>
                    }
                    copy={filterSummary}
                    noun="matching trips"
                    state="empty"
                    title="No trips match"
                  />
                ) : (
                  <RequestSurface
                    action={
                      <LinkButton href="/trips/new" icon={Plus}>Create a trip</LinkButton>
                    }
                    copy="Add where you are going and when, and the timeline follows."
                    noun="trips"
                    state="empty"
                  />
                )
              )}
            </section>
          </>
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
