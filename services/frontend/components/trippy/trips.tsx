"use client";

import { ArrowRight, MapPin, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import type { GlobeResponse, GlobeTrip } from "../../types";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import styles from "./styles.module.css";
import { chooseCurrentTrip, tripDateRange, tripLocationSummary, tripStatus } from "./data";
import { formatRequestError, PageHeading, RequestSurface } from "./common";
import { Badge, LinkButton, Shell } from "./ui";

const statusOptions = ["All", "Current", "Upcoming", "Completed"] as const;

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
      <Shell navTripId={chooseCurrentTrip(trips)?.id}>
        <PageHeading
          actions={<LinkButton href="/trips/new" icon={Plus}>New trip</LinkButton>}
          copy="Open a trip, compare dates, or find a destination without changing the globe selection."
          eyebrow="Trip library"
          title="Trips"
        />

        {loading ? <RequestSurface noun="trips" state="loading" /> : null}
        {!loading && error ? <RequestSurface error={error} noun="trips" onRetry={loadTrips} state="error" /> : null}
        {!loading && !error ? (
          <>
            <section className={styles.libraryToolbar} aria-label="Trip library filters">
              <label className={styles.librarySearch}>
                <Search aria-hidden="true" size={17} />
                <span className={styles.visuallyHidden}>Search trip library</span>
                <input
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search trips or destinations"
                  value={query}
                />
              </label>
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
                <div><span className={styles.eyebrow}>Library</span><h2>Your journeys</h2></div>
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
                        <span>{trip.destinations.length} destinations · {trip.items_count ?? 0} items</span>
                      </span>
                      <span className={styles.libraryRowEnd}>
                        <Badge>{tripStatus(trip)}</Badge>
                        <ArrowRight aria-hidden="true" size={18} />
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <RequestSurface
                  backHref={trips.length ? "/trips" : "/trips/new"}
                  noun={trips.length ? "matching trips" : "trips"}
                  state="empty"
                />
              )}
            </section>
          </>
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
