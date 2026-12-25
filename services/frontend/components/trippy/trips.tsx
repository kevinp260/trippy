"use client";

import { Plus, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import type { GlobeResponse, GlobeTrip } from "../../types";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import styles from "./trips.module.css";
import { chooseCurrentTrip, tripDateRange, tripLocationSummary, tripStatus } from "./data";
import { formatRequestError, RequestSurface } from "./common";
import { Badge, Button, Chips, Line, Lines, LinkButton, SearchInput, Thumb, type BadgeTone } from "../kit";
import { Shell } from "../layout/shell";
import { PageHeading } from "../layout/page-heading";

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

function isOpenTrip(trip: GlobeTrip) {
  return tripStatus(trip) !== "Completed";
}

/** The trip you are on is the one marked in orange: it is where you are. */
export function statusTone(trip: GlobeTrip): BadgeTone {
  const status = tripStatus(trip);
  if (status === "Current") return "now";
  return status === "Upcoming" ? "info" : "neutral";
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
          pageActions={[{ id: "new-trip", label: "New trip", icon: Plus, href: "/trips/new", weight: "primary" }]}
          copy="Everywhere you're going, and everywhere you've been."
          title="Trips"
        />

        {!loading && error ? <RequestSurface error={error} noun="trips" onRetry={loadTrips} state="error" /> : null}
        {!loading && !error ? (
          <>
            <div className={styles.toolbar}>
              {/* Filters this list only. Searching inside bookings is the job
                  of the search at the top. */}
              <SearchInput
                aria-label="Filter trips"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Filter by name or place"
                trailing={<span aria-live="polite" className={styles.count}>{filteredTrips.length} of {trips.length}</span>}
                value={query}
              />
              <Chips label="Trip status" onChange={setStatus} options={statusOptions.map((option) => ({ value: option, label: option }))} value={status} />
            </div>

              {filteredTrips.length ? (
                <Lines>
                  {filteredTrips.map((trip) => (
                    <Line
                      key={trip.id}
                      leading={<Thumb image={trip.cover_image} />}
                      meta={(
                        <>
                          <span className={styles.dates}>{tripDateRange(trip)}</span>
                          {" · "}{tripLocationSummary(trip)}
                        </>
                      )}
                      title={trip.title}
                      to={`/trips/${trip.id}`}
                      trailing={isOpenTrip(trip) ? <Badge tone={statusTone(trip)}>{tripStatus(trip)}</Badge> : null}
                    />
                  ))}
                </Lines>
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
          </>
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
