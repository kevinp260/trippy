"use client";

import { ArrowRight, CalendarDays, ImageIcon, Map, MapPinned, Plane, Plus } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import type { GlobeResponse, GlobeTrip, TripDashboardResponse, TripMapDataResponse } from "../../types";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { GoogleTripMap } from "./maps/google-trip-map";
import { MapLibreGlobe } from "./maps/maplibre-globe";
import type { MapDestination } from "./maps/map-data";
import styles from "./styles.module.css";
import { globeTripFallback, globeTripsToMapTrips, tripDateRange, tripMapDataToPlaces, tripStatus } from "./data";
import { formatRequestError, RequestSurface } from "./common";
import { NowBarText } from "./next-up";
import { MetricCard } from "./travel-components";
import tripMode from "./trip-mode.module.css";
import { Badge, LinkButton, Shell } from "./ui";

function statusTone(status: string): "neutral" | "info" | "success" {
  if (status === "Current") return "info";
  if (status === "Upcoming") return "success";
  return "neutral";
}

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
  // During a trip, a slim bar over the globe on phones: where you are and
  // what is next, opening Today. The globe itself is unchanged.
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
  return (
    <AuthGuard>
      <Shell busy={loading || mapLoading} currentTrip={selectedTrip} fullBleed>
        {!loading && error && !trips.length ? (
          <RequestSurface error={error} noun="trips" onRetry={() => setReloadKey((value) => value + 1)} state="error" />
        ) : null}
        {!loading && !error ? (
          <>
            <section className={`${styles.globeSection} ${styles.dashboardGlobeSection}`} id="globe">
              <div className={`${styles.globeStage} ${styles.dashboardGlobeStage}`}>
                <header className={styles.dashboardHeroCopy}>
                  <h1>Your travel world</h1>
                  {hasTrips ? (
                    <p>See everywhere you&apos;ve been,<br />and where to next.</p>
                  ) : (
                    <p>The globe fills in as you add trips.<br />Start with one.</p>
                  )}
                </header>

                <div className={`${styles.dashboardMapViewport} ${mapMode === "globe" && currentTrip && nowBar ? tripMode.nowBarHost : ""}`}>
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
                    <RequestSurface backHref={`/trips/${selectedTripId}`} noun="located trip places" state="empty" />
                  )}
                  {mapMode === "globe" && currentTrip && nowBar ? (
                    <Link aria-label={`Open Today for ${currentTrip.title}`} className={tripMode.nowBar} href="/today">
                      <NowBarText city={nowBar.current_city || currentTrip.main_location} item={nowBar.next_item} />
                      <ArrowRight aria-hidden="true" size={16} />
                    </Link>
                  ) : null}
                </div>

                <section aria-label="Travel summary" className={styles.dashboardGlobeStats}>
                  <MetricCard href={hasTrips ? "/trips" : null} icon={Plane} label="Total trips" tone="blue" value={hasTrips ? trips.length : "\u2014"} />
                  <MetricCard href={hasTrips ? (selectedTrip ? `/trips/${selectedTrip.id}` : "/trips") : null} icon={MapPinned} label="Destinations" tone="teal" value={hasTrips ? destinationCount : "\u2014"} />
                  <MetricCard href={hasTrips ? (selectedTrip ? `/trips/${selectedTrip.id}/memories` : "/trips") : null} icon={ImageIcon} label="Memories" tone="orange" value={hasTrips ? memoryCount : "\u2014"} />
                </section>

                {mapMode === "globe" && selectedTrip ? (
                  <article className={styles.globeSelection}>
                    <span className={styles.dashboardSelectionEyebrow}>{tripStatus(selectedTrip)} trip</span>
                    <div className={styles.dashboardSelectionBody}>
                      <div>
                        <h2>{selectedTrip.title}</h2>
                        <p className={styles.dashboardSelectionDate}><CalendarDays aria-hidden="true" size={14} />{tripDateRange(selectedTrip)}</p>
                      </div>
                      <span
                        aria-hidden="true"
                        className={styles.dashboardTripPreview}
                        style={selectedTrip.cover_image ? { backgroundImage: `url(${encodeURI(selectedTrip.cover_image)})` } : undefined}
                      />
                    </div>
                    <div className={styles.globeSelectionActions}>
                      <Link className={styles.dashboardOpenTrip} href={`/trips/${selectedTrip.id}`}>
                        Open trip <ArrowRight aria-hidden="true" size={16} />
                      </Link>
                      <button aria-label={`Explore ${selectedTrip.title} map`} className={styles.dashboardMapButton} onClick={() => setMapMode("trip")} title="Explore trip map" type="button"><Map aria-hidden="true" size={17} /></button>
                    </div>
                  </article>
                ) : mapMode === "globe" ? (
                  <article className={`${styles.globeSelection} ${styles.globeSelectionEmpty}`}>
                    <h2>Add your first trip</h2>
                    <p>
                      You don&apos;t need the whole itinerary. A city and rough dates are enough, and
                      flights, stays and tickets can follow later.
                    </p>
                    <div className={styles.globeSelectionActions}>
                      <LinkButton href="/trips/new" icon={Plus}>New trip</LinkButton>
                    </div>
                  </article>
                ) : null}

                {trips.length ? (
                  <section className={styles.dashboardTripLibrary} aria-label="Your trips">
                    <header>
                      <div><span>Trip library</span><strong>Your trips</strong></div>
                      <Link href="/trips">View all</Link>
                    </header>
                    <div>
                      {trips.slice(0, 4).map((trip) => (
                        <button
                          aria-pressed={selectedTripId === trip.id}
                          key={trip.id}
                          onClick={() => selectTrip(trip.id)}
                          type="button"
                        >
                          <span
                            aria-hidden="true"
                            className={`${styles.dashboardTripThumb} ${styles[`dashboardTripThumb${(trips.indexOf(trip) % 4) + 1}`]}`}
                            style={trip.cover_image ? { backgroundImage: `url(${encodeURI(trip.cover_image)})` } : undefined}
                          />
                          <span><strong>{trip.title}</strong><small>{tripDateRange(trip)}</small></span>
                          <Badge tone={statusTone(tripStatus(trip))}>{tripStatus(trip)}</Badge>
                        </button>
                      ))}
                    </div>
                    <Link className={styles.dashboardTripAdd} href="/trips/new">
                      <Plus aria-hidden="true" size={15} /> Add new trip
                    </Link>
                  </section>
                ) : null}
              </div>
            </section>
          </>
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
