"use client";

import { ArrowRight, CalendarDays, ImageIcon, Map, MapPinned, Plane, Plus } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import type { GlobeResponse, GlobeTrip, TripMapDataResponse } from "../../types";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { GoogleTripMap } from "./maps/google-trip-map";
import { MapLibreGlobe } from "./maps/maplibre-globe";
import type { MapDestination } from "./maps/map-data";
import styles from "./trippy-prototypes.module.css";
import { globeTripFallback, globeTripsToMapTrips, tripDateRange, tripMapDataToPlaces, tripStatus } from "./trippy-data";
import { formatRequestError, TrippyRequestSurface } from "./trippy-integrated-common";
import { TrippyMetricCard } from "./trippy-travel-components";
import { TrippyBadge, TrippyShell } from "./trippy-ui";

function statusTone(status: string): "neutral" | "info" | "success" {
  if (status === "Current") return "info";
  if (status === "Upcoming") return "success";
  return "neutral";
}

export function TrippyDashboard() {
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
  return (
    <AuthGuard>
      <TrippyShell currentTrip={selectedTrip} fullBleed>
        {loading ? <TrippyRequestSurface noun="trips" state="loading" /> : null}
        {!loading && error && !trips.length ? (
          <TrippyRequestSurface error={error} noun="trips" onRetry={() => setReloadKey((value) => value + 1)} state="error" />
        ) : null}
        {!loading && !error ? (
          <>
            <section className={`${styles.globeSection} ${styles.dashboardGlobeSection}`} id="globe">
              <div className={`${styles.globeStage} ${styles.dashboardGlobeStage}`}>
                <header className={styles.dashboardHeroCopy}>
                  <h1>Your travel world</h1>
                  <p>See everywhere you&apos;ve been,<br />and where to next.</p>
                </header>

                <div className={styles.dashboardMapViewport}>
                  {mapMode === "globe" ? (
                    <MapLibreGlobe
                      dashboardMode
                      fallbackReason="provider"
                      onSelectDestination={selectDestination}
                      selectedDestinationId={selectedDestinationId}
                      selectedTripId={selectedTripId}
                      trips={visibleGlobeTrips}
                    />
                  ) : mapLoading ? (
                    <TrippyRequestSurface noun="trip map" state="loading" />
                  ) : detailedPlaces.length ? (
                    <GoogleTripMap
                      onBack={() => setMapMode("globe")}
                      places={detailedPlaces}
                      tripId={selectedTripId}
                    />
                  ) : (
                    <TrippyRequestSurface backHref={`/trips/${selectedTripId}`} noun="located trip places" state="empty" />
                  )}
                </div>

                <section aria-label="Travel summary" className={styles.dashboardGlobeStats}>
                  <TrippyMetricCard href="/trips" icon={Plane} label="Total trips" tone="blue" value={trips.length} />
                  <TrippyMetricCard href={selectedTrip ? `/trips/${selectedTrip.id}` : "/trips"} icon={MapPinned} label="Destinations" tone="teal" value={destinationCount} />
                  <TrippyMetricCard href={selectedTrip ? `/trips/${selectedTrip.id}/memories` : "/trips"} icon={ImageIcon} label="Memories" tone="orange" value={memoryCount} />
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
                  <article className={styles.globeSelection}>
                    <div className={styles.selectionTop}>
                      <TrippyBadge tone="info">Start here</TrippyBadge>
                    </div>
                    <h2>No trips yet</h2>
                    <p>Create a trip to place its destinations on your travel world.</p>
                    <div className={styles.globeSelectionActions}>
                      <Link className={styles.textLink} href="/trips/new">
                        Create trip <ArrowRight aria-hidden="true" size={16} />
                      </Link>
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
                          <TrippyBadge tone={statusTone(tripStatus(trip))}>{tripStatus(trip)}</TrippyBadge>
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
      </TrippyShell>
    </AuthGuard>
  );
}
