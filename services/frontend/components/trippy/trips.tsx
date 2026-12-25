"use client";

import { Luggage, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import type { GlobeResponse, GlobeTrip } from "../../types";
import { openSheet } from "../../lib/sheet-url";
import { Button, PictureLine, Section, StatePanel, Thumb } from "../kit";
import { AccountLink } from "../layout/account-link";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { Shell } from "../layout/shell";
import { Split, useWide } from "../layout/split";
import { formatRequestError, RequestSurface } from "./common";
import { chooseCurrentTrip, daysUntil, globeTripFallback, globeTripsToMapTrips, localDateKey, tripDateRange, tripLocationSummary, tripStatus } from "./data";
import { MapLibreGlobe } from "./maps/maplibre-globe";
import styles from "./trips.module.css";

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** Where a trip stands, in two or three words. */
function standing(trip: GlobeTrip) {
  const today = localDateKey();
  const status = tripStatus(trip, today);
  if (status === "Current" && trip.start_date) {
    const day = daysUntil(today, trip.start_date) + 1;
    return trip.end_date ? `Day ${day} of ${daysUntil(trip.end_date, trip.start_date) + 1}` : "Today";
  }
  if (status === "Upcoming" && trip.start_date) {
    const days = daysUntil(trip.start_date, today);
    return days === 1 ? "Tomorrow" : `${days} days`;
  }
  return trip.media_count ? plural(trip.media_count, "photo") : null;
}

/** What is on or ahead, then loose ideas, then the years gone by. */
function grouped(trips: GlobeTrip[]) {
  const ahead: GlobeTrip[] = [];
  const undated: GlobeTrip[] = [];
  const years = new Map<string, GlobeTrip[]>();
  for (const trip of trips) {
    const status = tripStatus(trip);
    if (status === "Draft") undated.push(trip);
    else if (status !== "Completed") ahead.push(trip);
    else {
      const year = (trip.start_date ?? trip.end_date ?? "").slice(0, 4);
      years.set(year, [...(years.get(year) ?? []), trip]);
    }
  }
  const start = (trip: GlobeTrip) => trip.start_date ?? trip.end_date ?? "";
  ahead.sort((a, b) => start(a).localeCompare(start(b)));
  return [
    { title: "Now and next", trips: ahead },
    { title: "No dates yet", trips: undated },
    ...[...years.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([year, list]) => ({
      title: year,
      trips: list.sort((a, b) => start(b).localeCompare(start(a))),
    })),
  ].filter((group) => group.trips.length);
}

/** Every trip, under the globe that shows where they went. */
export function Trips() {
  const { authorizedRequest, isAuthenticated, ready } = useAuth();
  const wide = useWide();
  const [trips, setTrips] = useState<GlobeTrip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [destinationId, setDestinationId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await authorizedRequest<GlobeResponse>("/trips/globe/");
      setTrips(response.trips);
      setSelectedId((current) => current || (chooseCurrentTrip(response.trips)?.id ?? ""));
    } catch (loadError) {
      setError(formatRequestError(loadError, "Unable to load your trips."));
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest]);

  useEffect(() => {
    if (ready && isAuthenticated) void load();
  }, [isAuthenticated, load, ready]);

  const groups = useMemo(() => grouped(trips), [trips]);
  const mapTrips = useMemo(() => {
    const located = globeTripsToMapTrips(trips);
    return located.length || !trips.length ? located : [globeTripFallback(trips[0])];
  }, [trips]);
  const countries = new Set(trips.flatMap((trip) => trip.destinations.map((destination) => destination.country_code).filter(Boolean))).size;
  const photos = trips.reduce((count, trip) => count + (trip.media_count ?? 0), 0);

  /** Turns the globe to a trip in the list. */
  function point(trip: GlobeTrip) {
    if (!wide || trip.id === selectedId) return;
    setSelectedId(trip.id);
    setDestinationId(mapTrips.find((entry) => entry.id === trip.id)?.destinations[0]?.id ?? null);
  }

  const globe = (
    <MapLibreGlobe
      dashboardMode
      onSelectDestination={(destination) => {
        setSelectedId(destination.tripId);
        setDestinationId(destination.id);
        document.getElementById(`trip-${destination.tripId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      }}
      selectedDestinationId={destinationId}
      selectedTripId={selectedId}
      trips={mapTrips}
    />
  );
  const summary = [plural(trips.length, "trip"), countries ? plural(countries, "country", "countries") : null, photos ? plural(photos, "photo") : null].filter(Boolean).join(", ");

  return (
    <AuthGuard>
      <Shell bleed busy={loading} navTripId={chooseCurrentTrip(trips)?.id}>
        <Split side={loading || error ? undefined : globe}>
          <header className={styles.world}>
            {wide || loading || error ? null : <div className={styles.globe}>{globe}</div>}
            <div>
              <h1>Your trips</h1>
              {trips.length ? <p>{summary}</p> : null}
            </div>
            <AccountLink />
          </header>

          <div className={styles.list}>
            {!loading && error ? <RequestSurface error={error} noun="trips" onRetry={load} state="error" /> : null}
            {!loading && !error && !trips.length ? (
              <StatePanel action={<Button icon={Plus} onClick={() => openSheet({ open: "add", kind: "trip" })}>New trip</Button>} icon={Luggage} title="Where to first?">
                Add where you are going and when. The globe fills in as you travel.
              </StatePanel>
            ) : null}
            {groups.map((group) => (
              <Section key={group.title} title={group.title}>
                <div>
                  {group.trips.map((trip) => (
                    <PictureLine
                      href={`/trips/${trip.id}`}
                      id={`trip-${trip.id}`}
                      key={trip.id}
                      meta={[trip.start_date || trip.end_date ? tripDateRange(trip) : null, tripLocationSummary(trip)].filter(Boolean).join(", ")}
                      note={standing(trip)}
                      onPoint={() => point(trip)}
                      picture={<Thumb icon={Luggage} image={trip.cover_image} />}
                      selected={trip.id === selectedId}
                      title={trip.title}
                    />
                  ))}
                </div>
              </Section>
            ))}
            {trips.length ? <Button icon={Plus} variant="secondary" wide onClick={() => openSheet({ open: "add", kind: "trip" })}>New trip</Button> : null}
          </div>
        </Split>
      </Shell>
    </AuthGuard>
  );
}
