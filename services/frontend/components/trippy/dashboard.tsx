"use client";

import { ArrowLeft, ArrowRight, Map, MapPinOff, Plus } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import type { GlobeResponse, GlobeTrip, TripDashboardResponse, TripMapDataResponse } from "../../types";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { GoogleTripMap } from "./maps/google-trip-map";
import { MapLibreGlobe } from "./maps/maplibre-globe";
import type { MapDestination } from "./maps/map-data";
import styles from "./globe.module.css";
import { globeTripFallback, globeTripsToMapTrips, timelineAnchor, tripDateRange, tripMapDataToPlaces, tripStatus } from "./data";
import { formatRequestError, RequestSurface } from "./common";
import { clock } from "./next-up";
import { statusTone } from "./trips";
import { Badge, Button, ButtonRow, Line, Lines, LinkButton, Note, Section, Stat, StatePanel, Stats, Thumb } from "../kit";
import { Shell } from "../layout/shell";

export function Dashboard() {
  const { authorizedRequest, isAuthenticated, ready } = useAuth();
  const [trips, setTrips] = useState<GlobeTrip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedTripId, setSelectedTripId] = useState("");
  const [selectedDestinationId, setSelectedDestinationId] = useState<string | null>(null);
  const [mapMode, setMapMode] = useState<"globe" | "trip">("globe");
  const [mapData, setMapData] = useState<TripMapDataResponse | null>(null);
  const [mapLoading, setMapLoading] = useState(false);
  // During a trip: where you are and what is next, opening Today.
  const [nowBar, setNowBar] = useState<Pick<TripDashboardResponse, "current_city" | "next_item"> | null>(null);

  const mapTrips = useMemo(() => globeTripsToMapTrips(trips), [trips]);
  const selectedTrip = trips.find((trip) => trip.id === selectedTripId) ?? trips[0] ?? null;
  const selectedMappedTrip = mapTrips.find((trip) => trip.id === selectedTripId) ?? null;
  const visibleGlobeTrips = useMemo(
    () => selectedMappedTrip || !selectedTrip ? mapTrips : [...mapTrips, globeTripFallback(selectedTrip)],
    [mapTrips, selectedMappedTrip, selectedTrip],
  );
  const detailedPlaces = useMemo(
    () => mapData ? tripMapDataToPlaces(mapData) : [],
    [mapData],
  );

  const loadTrips = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await authorizedRequest<GlobeResponse>("/trips/globe/");
      setTrips(response.trips);
      setSelectedTripId((current) => {
        if (response.trips.some((trip) => trip.id === current)) return current;
        const hasLocatedDestination = (trip: GlobeTrip) => trip.destinations.some((destination) =>
          destination.effective_latitude !== null && destination.effective_longitude !== null,
        );
        const preferredTrip = response.trips.find((trip) => hasLocatedDestination(trip) && tripStatus(trip) === "Current")
          ?? response.trips.find((trip) => hasLocatedDestination(trip) && tripStatus(trip) === "Upcoming")
          ?? response.trips.find(hasLocatedDestination)
          ?? response.trips.find((trip) => tripStatus(trip) === "Current")
          ?? response.trips.find((trip) => tripStatus(trip) === "Upcoming")
          ?? response.trips[0];
        return preferredTrip?.id ?? "";
      });
    } catch (loadError) {
      setError(formatRequestError(loadError, "Unable to load trips."));
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest]);

  useEffect(() => {
    if (!ready || !isAuthenticated) return;
    void loadTrips();
  }, [isAuthenticated, loadTrips, ready, reloadKey]);

  const currentTrip = useMemo(() => trips.find((trip) => tripStatus(trip) === "Current") ?? null, [trips]);

  useEffect(() => {
    if (!currentTrip) {
      setNowBar(null);
      return;
    }
    let cancelled = false;
    void authorizedRequest<TripDashboardResponse>(`/trips/${currentTrip.id}/dashboard/?timezone=${encodeURIComponent(currentTrip.timezone)}`)
      .then((response) => {
        if (!cancelled) setNowBar({ current_city: response.current_city, next_item: response.next_item });
      })
      // The bar is a shortcut; without it the globe works as before.
      .catch(() => {
        if (!cancelled) setNowBar(null);
      });
    return () => { cancelled = true; };
  }, [authorizedRequest, currentTrip]);

  useEffect(() => {
    if (mapMode !== "trip" || !selectedTripId) return;
    let cancelled = false;
    setMapLoading(true);
    setMapData(null);
    void authorizedRequest<TripMapDataResponse>(`/trips/${selectedTripId}/map-data/`)
      .then((response) => {
        if (!cancelled) setMapData(response);
      })
      .catch((loadError) => {
        if (!cancelled) setError(formatRequestError(loadError, "Unable to load trip map data."));
      })
      .finally(() => {
        if (!cancelled) setMapLoading(false);
      });
    return () => { cancelled = true; };
  }, [authorizedRequest, mapMode, selectedTripId]);

  function selectDestination(destination: MapDestination) {
    setSelectedTripId(destination.tripId);
    setSelectedDestinationId(destination.id);
  }

  function selectTrip(tripId: string) {
    setSelectedTripId(tripId);
    setSelectedDestinationId(null);
    setMapMode("globe");
  }

  const destinationCount = trips.reduce((count, trip) => count + trip.destinations.length, 0);
  const memoryCount = trips.reduce((count, trip) => count + (trip.media_count ?? 0), 0);
  const hasTrips = trips.length > 0;
  const otherTrips = trips.filter((trip) => trip.id !== selectedTrip?.id);
  const nextItem = nowBar?.next_item ?? null;
  const nextAt = nextItem ? timelineAnchor(nextItem) : null;
  return (
    <AuthGuard>
      <Shell busy={loading || mapLoading} currentTrip={selectedTrip} fullBleed>
        {!loading && error && !trips.length ? (
          <RequestSurface error={error} noun="trips" onRetry={() => setReloadKey((value) => value + 1)} state="error" />
        ) : null}
        {!loading && !error ? (
          <div className={styles.stage} id="globe">
            <div className={styles.globe}>
              {mapMode === "globe" ? (
                <MapLibreGlobe
                  dashboardMode
                  fallbackReason="provider"
                  onSelectDestination={selectDestination}
                  selectedDestinationId={selectedDestinationId}
                  selectedTripId={selectedTripId}
                  trips={visibleGlobeTrips}
                />
              ) : mapLoading ? null : detailedPlaces.length ? (
                <GoogleTripMap
                  onBack={() => setMapMode("globe")}
                  places={detailedPlaces}
                  tripId={selectedTripId}
                />
              ) : (
                <StatePanel
                  action={<Button icon={ArrowLeft} onClick={() => setMapMode("globe")} variant="secondary">Back to the globe</Button>}
                  icon={MapPinOff}
                  title="Nothing on the map yet"
                >
                  Places show here once they have a location.
                </StatePanel>
              )}
            </div>

            {mapMode === "globe" ? (
              <div className={styles.panel}>
                <header>
                  <h1 data-page-heading>Your travel world</h1>
                  {hasTrips ? null : <p>The globe fills in as you add trips.</p>}
                </header>

                {currentTrip && nowBar ? (
                  <Link aria-label={`Open Today for ${currentTrip.title}`} className={styles.now} href="/today">
                    <span className={styles.nowDot} aria-hidden="true" />
                    <span>
                      <strong>{nowBar.current_city || currentTrip.main_location ? `In ${nowBar.current_city || currentTrip.main_location}` : "On your trip"}</strong>
                      <small>{nextItem ? `Next: ${nextItem.display_title}${nextAt ? ` ${clock(nextAt, nextItem.timezone)}` : ""}` : "Nothing else planned"}</small>
                    </span>
                    <ArrowRight aria-hidden="true" size={20} />
                  </Link>
                ) : null}

                {selectedTrip ? (
                  <article aria-label={selectedTrip.title} className={styles.chosen}>
                    <div>
                      <h2>{selectedTrip.title}</h2>
                      <p>{tripDateRange(selectedTrip)}</p>
                    </div>
                    <Badge tone={statusTone(selectedTrip)}>{tripStatus(selectedTrip)}</Badge>
                    <ButtonRow>
                      <LinkButton href={`/trips/${selectedTrip.id}`} icon={ArrowRight}>Open trip</LinkButton>
                      <Button icon={Map} onClick={() => setMapMode("trip")} variant="secondary">Map</Button>
                    </ButtonRow>
                  </article>
                ) : (
                  <article className={styles.chosen}>
                    <div>
                      <h2>Add your first trip</h2>
                      <p>A city and rough dates are enough. Flights, stays and tickets can follow later.</p>
                    </div>
                    <LinkButton href="/trips/new" icon={Plus}>New trip</LinkButton>
                  </article>
                )}

                {hasTrips ? (
                  <Stats>
                    <Stat href="/trips" label={trips.length === 1 ? "Trip" : "Trips"} value={trips.length} />
                    <Stat label={destinationCount === 1 ? "Place" : "Places"} value={destinationCount} />
                    <Stat href="/memories" label={memoryCount === 1 ? "Memory" : "Memories"} value={memoryCount} />
                  </Stats>
                ) : null}

                {/* The chosen trip is above, so these are the others: a tap
                    turns the globe to one. */}
                {otherTrips.length ? (
                  <Section actions={<LinkButton href="/trips" variant="quiet">All trips</LinkButton>} title="Other trips">
                    <Lines>
                      {otherTrips.slice(0, 4).map((trip) => (
                        <Line
                          key={trip.id}
                          leading={<Thumb image={trip.cover_image} />}
                          meta={tripDateRange(trip)}
                          onOpen={() => selectTrip(trip.id)}
                          title={trip.title}
                          trailing={tripStatus(trip) === "Completed" ? null : <Badge tone={statusTone(trip)}>{tripStatus(trip)}</Badge>}
                        />
                      ))}
                    </Lines>
                  </Section>
                ) : hasTrips ? <Note>Every trip you add shows here and on the globe.</Note> : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
