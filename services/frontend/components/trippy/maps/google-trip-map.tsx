"use client";

import { ArrowLeft, Building2, CloudOff, ExternalLink, LocateFixed, MapPin, Navigation, TrainFront } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Badge, Button, IconButton } from "../ui";
import { buildExternalMapUrl, getMapTrip, tripMapPlaces, type MapDestination } from "./map-data";
import { loadGoogleMapLibraries } from "./google-loader";
import styles from "./maps.module.css";

type GoogleStatus = "loading" | "ready" | "fallback";

/** Street level: the closest the opening view goes when places sit together. */
const MAX_FIT_ZOOM = 15;
/** A single place has nothing to be fitted against, so it gets a fixed zoom. */
const SINGLE_PLACE_ZOOM = 13;
const MAP_PADDING = { top: 56, right: 56, bottom: 56, left: 56 };
/** The compact map is a side panel, so it cannot spare as much edge. */
const COMPACT_PADDING = { top: 28, right: 28, bottom: 28, left: 28 };

function placeIcon(kind: MapDestination["kind"]) {
  if (kind === "station") return TrainFront;
  if (kind === "hotel") return Building2;
  if (kind === "airport") return Navigation;
  return MapPin;
}

export function GoogleTripMap({
  tripId,
  places: providedPlaces,
  forceFallback = false,
  compact = false,
  onBack,
}: {
  tripId: string;
  places?: readonly MapDestination[];
  forceFallback?: boolean;
  compact?: boolean;
  onBack: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const trafficRef = useRef<google.maps.TrafficLayer | null>(null);
  const [trafficEnabled, setTrafficEnabled] = useState(false);
  const [status, setStatus] = useState<GoogleStatus>("loading");
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const mapId = process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID;
  const places = providedPlaces ?? tripMapPlaces[tripId] ?? getMapTrip(tripId).destinations;
  const locatedPlaces = useMemo(
    () => places.filter((place): place is MapDestination & { coordinates: [number, number] } => Boolean(place.coordinates)),
    [places],
  );

  useEffect(() => {
    if (forceFallback || !apiKey || !mapId || !locatedPlaces.length || !containerRef.current) {
      setStatus("fallback");
      return;
    }

    let cancelled = false;
    const markers: google.maps.marker.AdvancedMarkerElement[] = [];

    void loadGoogleMapLibraries(apiKey).then(async ([{ Map, TrafficLayer }, { AdvancedMarkerElement }, { LatLngBounds, event }]) => {
      if (cancelled || !containerRef.current) return;

      // Frame the places rather than averaging them. A trip with a flight holds
      // both airports, and the mean of Tirana and Barcelona is open sea; at the
      // fixed city zoom this used, that put every marker off screen and the map
      // looked broken.
      const bounds = new LatLngBounds();
      locatedPlaces.forEach((place) => {
        bounds.extend({ lat: place.coordinates[1], lng: place.coordinates[0] });
      });

      const map = new Map(containerRef.current, {
        center: bounds.getCenter(),
        zoom: SINGLE_PLACE_ZOOM,
        mapId,
        disableDefaultUI: true,
        clickableIcons: false,
        gestureHandling: "greedy",
      });

      // One place, or several on the same street, gives bounds with no real
      // area, and fitting those zooms into the pavement. The centre is already
      // right there, so only the zoom needs holding back.
      if (locatedPlaces.length > 1) {
        map.fitBounds(bounds, compact ? COMPACT_PADDING : MAP_PADDING);
        event.addListenerOnce(map, "idle", () => {
          const fitted = map.getZoom();
          if (fitted !== undefined && fitted > MAX_FIT_ZOOM) {
            map.setZoom(MAX_FIT_ZOOM);
          }
        });
      }
      const traffic = new TrafficLayer();
      mapRef.current = map;
      trafficRef.current = traffic;

      locatedPlaces.forEach((place, index) => {
        const markerContent = document.createElement("div");
        markerContent.className = styles.googleMarker;
        markerContent.textContent = String(index + 1);
        markers.push(new AdvancedMarkerElement({
          map,
          position: { lat: place.coordinates[1], lng: place.coordinates[0] },
          title: place.name,
          content: markerContent,
        }));
      });
      setStatus("ready");
    }).catch(() => setStatus("fallback"));

    return () => {
      cancelled = true;
      markers.forEach((marker) => { marker.map = null; });
      trafficRef.current?.setMap(null);
      trafficRef.current = null;
      mapRef.current = null;
    };
  }, [apiKey, compact, forceFallback, locatedPlaces, mapId]);

  useEffect(() => {
    trafficRef.current?.setMap(trafficEnabled ? mapRef.current : null);
  }, [trafficEnabled, status]);

  const externalUrls = useMemo(() => new Map(places.map((place) => [
    place.id,
    buildExternalMapUrl(process.env.NEXT_PUBLIC_GOOGLE_MAPS_EXTERNAL_URL, place),
  ])), [places]);

  if (status === "fallback") {
    return <GoogleMapFallback compact={compact} hasLocatedPlaces={locatedPlaces.length > 0} onBack={onBack} places={places} externalUrls={externalUrls} />;
  }

  return (
    <div className={`${styles.providerFrame} ${compact ? styles.compactGoogleMap : ""}`} data-map-provider="google">
      <div aria-label="Detailed trip map" className={styles.googleCanvas} ref={containerRef} role="application" />
      {status === "loading" ? <div className={styles.mapLoading}><LocateFixed aria-hidden="true" size={22} /><strong>Loading trip map</strong><span>Requesting Google Maps</span></div> : null}
      <div className={styles.mapTopControls}>
        <Button icon={ArrowLeft} onClick={onBack} variant="secondary">Back to globe</Button>
        <label className={styles.trafficToggle}>
          <input checked={trafficEnabled} onChange={(event) => setTrafficEnabled(event.target.checked)} type="checkbox" />
          <span>Traffic</span>
        </label>
      </div>
      <div className={styles.livePlaceRail}>
        {places.map((place, index) => {
          const externalUrl = externalUrls.get(place.id);
          return (
            <div key={place.id}>
              <span>{index + 1}</span>
              <strong>{place.name}</strong>
              {externalUrl ? <a aria-label={`Open ${place.name} in Google Maps`} href={externalUrl} rel="noreferrer" target="_blank"><ExternalLink aria-hidden="true" size={15} /></a> : null}
            </div>
          );
        })}
      </div>
      <div className={styles.providerLabel}><Badge tone="info">Google map</Badge><span>{places.length} trip places</span></div>
    </div>
  );
}

function GoogleMapFallback({
  places,
  externalUrls,
  onBack,
  hasLocatedPlaces,
  compact,
}: {
  places: readonly MapDestination[];
  externalUrls: ReadonlyMap<string, string | null>;
  onBack: () => void;
  hasLocatedPlaces: boolean;
  compact: boolean;
}) {
  return (
    <div className={`${styles.googleFallback} ${!hasLocatedPlaces ? styles.googleFallbackUnlocated : ""} ${compact ? styles.compactGoogleFallback : ""}`} data-map-provider="google-fallback" data-map-reason={hasLocatedPlaces ? "provider" : "unlocated"}>
      <div className={`${styles.fallbackMapCanvas} ${!hasLocatedPlaces ? styles.fallbackMapCanvasUnlocated : ""}`} aria-label="Trip places fallback map" role="img">
        {hasLocatedPlaces ? <>
          <span className={`${styles.fallbackRoad} ${styles.fallbackRoadOne}`} />
          <span className={`${styles.fallbackRoad} ${styles.fallbackRoadTwo}`} />
          <span className={styles.fallbackRoute} />
          {places.map((place, index) => place.coordinates ? (
            <span className={styles.fallbackMapMarker} key={place.id} style={{ left: `${20 + (index * 19) % 68}%`, top: `${64 - (index * 13) % 43}%` }}>{index + 1}</span>
          ) : null)}
        </> : null}
        <div className={styles.fallbackNotice}>
          {hasLocatedPlaces ? <CloudOff aria-hidden="true" size={18} /> : <LocateFixed aria-hidden="true" size={18} />}
          <span>
            <strong>{hasLocatedPlaces ? "Google map unavailable" : "Map points need coordinates"}</strong>
            <small>{hasLocatedPlaces ? "Saved places remain accessible" : "Saved location names remain accessible"}</small>
          </span>
        </div>
      </div>
      {!compact ? <div className={styles.placeFallbackPanel}>
        <div className={styles.placeFallbackHeader}>
          <div><Badge tone="warning">Provider off</Badge><h3>Trip places</h3></div>
          <IconButton icon={ArrowLeft} label="Back to globe" onClick={onBack} />
        </div>
        <div className={styles.fallbackPlaceList}>
          {places.map((place, index) => {
            const Icon = placeIcon(place.kind);
            const externalUrl = externalUrls.get(place.id);
            return (
              <article key={place.id}>
                <span className={styles.placeNumber}>{index + 1}</span>
                <div>
                  <strong>{place.name}</strong>
                  <span>{place.address === place.name ? "Timeline location" : place.address}</span>
                </div>
                {externalUrl ? <a aria-label={`Open ${place.name} in Google Maps`} href={externalUrl} rel="noreferrer" target="_blank"><Icon aria-hidden="true" size={16} /><ExternalLink aria-hidden="true" size={13} /></a> : null}
                <details className={styles.fallbackAdvancedDetails}>
                  <summary>Advanced map/data details</summary>
                  <span>{place.coordinates ? `${place.coordinates[1].toFixed(4)}, ${place.coordinates[0].toFixed(4)}` : "Coordinates not set"}</span>
                </details>
              </article>
            );
          })}
        </div>
      </div> : null}
    </div>
  );
}
