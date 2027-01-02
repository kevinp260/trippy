"use client";

import { ImageIcon, Luggage, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import type { GlobeResponse, GlobeTrip } from "../../types";
import { tripCover } from "../../lib/media-url";
import { recentAnswer } from "../../lib/recent-answers";
import { openSheet } from "../../lib/sheet-url";
import { Button, MapThumb, PictureLine, Section, SkeletonList, StatePanel } from "../kit";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { PageHeading } from "../layout/page-heading";
import { Shell } from "../layout/shell";
import { Split, useWide } from "../layout/split";
import { formatRequestError, RequestSurface } from "./common";
import { chooseCurrentTrip, daysUntil, globeTripFallback, globeTripsToMapTrips, localDateKey, tripDateRange, tripLocationSummary, tripStatus } from "./data";
import { MapLibreGlobe } from "./maps/maplibre-globe";
import { TripsGlobe } from "./trips-globe";
import styles from "./trips.module.css";
import { yearInTitle } from "./undated";

const NOWHERE: [] = [];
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
  return trip.media_count
    ? <span className={styles.photos}><ImageIcon aria-hidden="true" size={15} />{trip.media_count}<span className={styles.srOnly}>{trip.media_count === 1 ? "photo" : "photos"}</span></span>
    : null;
}

/** The year an undated trip was in. Only for one gone by: a coming one is a plan. */
function yearGoneBy(title: string) {
  const year = yearInTitle(title);
  return year && year < localDateKey().slice(0, 4) ? year : null;
}

/** What is on or ahead, then loose ideas, then the years gone by. */
function grouped(trips: GlobeTrip[]) {
  const ahead: GlobeTrip[] = [];
  const undated: GlobeTrip[] = [];
  const years = new Map<string, GlobeTrip[]>();
  for (const trip of trips) {
    const status = tripStatus(trip);
    const named = status === "Draft" ? yearGoneBy(trip.title) : null;
    if (named) years.set(named, [...(years.get(named) ?? []), trip]);
    else if (status === "Draft") undated.push(trip);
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
  const [trips, setTrips] = useState(() => recentAnswer<GlobeResponse>("/trips/globe/")?.trips ?? []);
  const [loading, setLoading] = useState(true);
  // Nothing to show yet, rather than nothing new.
  const waiting = loading && !trips.length;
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
  const places = useMemo(() => new Map(mapTrips.map((trip) => [trip.id, trip.destinations.flatMap(({ coordinates }) => (
    coordinates ? [{ longitude: coordinates[0], latitude: coordinates[1] }] : []
  ))])), [mapTrips]);
  const countries = new Set(trips.flatMap((trip) => trip.destinations.map((destination) => destination.country_code).filter(Boolean))).size;
  const photos = trips.reduce((count, trip) => count + (trip.media_count ?? 0), 0);

  /** Turns the globe to a trip in the list. */
  function point(trip: GlobeTrip) {
    if (!wide || trip.id === selectedId) return;
    setSelectedId(trip.id);
    setDestinationId(mapTrips.find((entry) => entry.id === trip.id)?.destinations[0]?.id ?? null);
  }

  const globe = ({ still, headroom }: { still: boolean; headroom: number }) => (
    <MapLibreGlobe
      dashboardMode
      headroom={headroom}
      onSelectDestination={(destination) => {
        setSelectedId(destination.tripId);
        setDestinationId(destination.id);
        if (wide) document.getElementById(`trip-${destination.tripId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      }}
      selectedDestinationId={still ? null : destinationId}
      selectedTripId={selectedId}
      still={still}
      trips={mapTrips}
    />
  );
  const summary = [plural(trips.length, "trip"), countries ? plural(countries, "country", "countries") : null, photos ? plural(photos, "photo") : null].filter(Boolean).join(", ");

  const row = (trip: GlobeTrip, id?: string) => (
    <PictureLine
      href={`/trips/${trip.id}`}
      id={id}
      key={trip.id}
      meta={[trip.start_date || trip.end_date ? tripDateRange(trip) : null, tripLocationSummary(trip)].filter(Boolean).join(", ")}
      note={standing(trip)}
      onPoint={id ? () => point(trip) : undefined}
      picture={<MapThumb here={tripStatus(trip) === "Current"} icon={Luggage} image={tripCover(trip, "small")} places={places.get(trip.id) ?? NOWHERE} />}
      selected={wide && trip.id === selectedId}
      title={trip.title}
    />
  );
  const picked = destinationId ? trips.find((trip) => trip.id === selectedId) : undefined;

  return (
    <AuthGuard>
      <Shell bleed busy={loading} navTripId={chooseCurrentTrip(trips)?.id}>
        <Split side={waiting || error ? undefined : globe({ still: false, headroom: 0 })}>
          <div className={styles.world}>
            {wide || waiting || error ? null : <TripsGlobe globe={globe} picked={picked ? row(picked) : null} />}
            <PageHeading copy={trips.length ? summary : undefined} title="Your trips" />
          </div>

          <div className={styles.list}>
            {waiting ? <SkeletonList groups={2} picture={60} rows={3} /> : null}
            {!loading && error ? <RequestSurface error={error} noun="trips" onRetry={load} state="error" /> : null}
            {!loading && !error && !trips.length ? (
              <StatePanel action={<Button icon={Plus} onClick={() => openSheet({ open: "add", kind: "trip" })}>New trip</Button>} icon={Luggage} title="Where to first?">
                Add where you are going and when. The globe fills in as you travel.
              </StatePanel>
            ) : null}
            {groups.map((group) => (
              <Section key={group.title} note={group.trips.length > 1 ? plural(group.trips.length, "trip") : undefined} title={group.title}>
                <div>
                  {group.trips.map((trip) => row(trip, `trip-${trip.id}`))}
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
