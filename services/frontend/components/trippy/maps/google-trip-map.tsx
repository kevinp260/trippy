"use client";

import { CloudOff, LocateFixed } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Switch, cx } from "../../kit";
import { loadGoogleMapLibraries } from "./google-loader";
import type { MapCoordinate } from "./map-data";
import styles from "./maps.module.css";

/** Street level: the closest the view goes when places sit together. */
const MAX_FIT_ZOOM = 15;
/** A single place has nothing to be fitted against, so it gets a fixed zoom. */
const SINGLE_PLACE_ZOOM = 14;
const PADDING = { top: 64, right: 56, bottom: 72, left: 56 };

export type MapPin = {
  id: string;
  name: string;
  coordinates: MapCoordinate;
  /** On the pin: its time in the plan, or the city. A dot without. */
  label?: string;
  /** The next thing: the one orange pin. */
  next?: boolean;
};

type Libraries = Awaited<ReturnType<typeof loadGoogleMapLibraries>>;

/**
 * The places of a day, or of a whole trip, on Google's streets. The map is made
 * once and stays; choosing another day moves it and changes the pins.
 */
export function GoogleTripMap({ pins, line = false, onSelect }: {
  pins: readonly MapPin[];
  /** Joins the pins in order: a day has one, a trip's saved places do not. */
  line?: boolean;
  onSelect?: (id: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const librariesRef = useRef<Libraries | null>(null);
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [failed, setFailed] = useState(false);
  const [traffic, setTraffic] = useState(false);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const mapId = process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID;
  const anything = pins.length > 0;
  // What is on the map, not which array it came in.
  const shown = useMemo(() => JSON.stringify(pins), [pins]);

  useEffect(() => {
    if (!apiKey || !mapId) {
      setFailed(true);
      return undefined;
    }
    // Nothing to show yet, so there is no map on the page either.
    if (!anything) return undefined;
    let cancelled = false;
    void loadGoogleMapLibraries(apiKey).then((libraries) => {
      if (cancelled || !containerRef.current) return;
      librariesRef.current = libraries;
      const [{ Map }] = libraries;
      setMap(new Map(containerRef.current, {
        center: { lat: 42, lng: 12 },
        zoom: 4,
        mapId,
        // As the device is set, like the page around it.
        colorScheme: "FOLLOW_SYSTEM",
        disableDefaultUI: true,
        clickableIcons: false,
        gestureHandling: "greedy",
      }));
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => {
      cancelled = true;
      setMap(null);
    };
  }, [anything, apiKey, mapId]);

  useEffect(() => {
    const libraries = librariesRef.current;
    const places = JSON.parse(shown) as MapPin[];
    if (!map || !libraries || !places.length) return undefined;
    const [{ Polyline }, { AdvancedMarkerElement }, { LatLngBounds, event }] = libraries;

    // Frame the places rather than averaging them: the mean of Tirana and
    // Barcelona is open sea.
    const bounds = new LatLngBounds();
    const path = places.map(({ coordinates: [lng, lat] }) => ({ lat, lng }));
    path.forEach((point) => bounds.extend(point));
    if (places.length === 1) {
      map.setCenter(path[0]);
      map.setZoom(SINGLE_PLACE_ZOOM);
    } else {
      // Several on one street have no area to fit; hold the zoom back.
      event.addListenerOnce(map, "idle", () => {
        const fitted = map.getZoom();
        if (fitted !== undefined && fitted > MAX_FIT_ZOOM) map.setZoom(MAX_FIT_ZOOM);
      });
      map.fitBounds(bounds, PADDING);
    }

    const markers = places.map((place, index) => {
      const content = document.createElement("div");
      content.className = cx(styles.pin, !place.label && styles.pinDot, place.next && styles.pinNext);
      content.textContent = place.label ?? "";
      const marker = new AdvancedMarkerElement({ map, position: path[index], title: place.name, content, gmpClickable: Boolean(selectRef.current) });
      if (selectRef.current) marker.addListener("click", () => selectRef.current?.(place.id));
      return marker;
    });
    const route = line && places.length > 1
      ? new Polyline({ map, path, strokeColor: window.matchMedia("(prefers-color-scheme: dark)").matches ? "#5fc2e8" : "#0c6d97", strokeOpacity: 0.85, strokeWeight: 3, geodesic: true })
      : null;
    return () => {
      markers.forEach((marker) => { marker.map = null; });
      route?.setMap(null);
    };
  }, [line, map, shown]);

  useEffect(() => {
    const libraries = librariesRef.current;
    if (!map || !libraries || !traffic) return undefined;
    const layer = new libraries[0].TrafficLayer();
    layer.setMap(map);
    return () => layer.setMap(null);
  }, [map, traffic]);

  if (failed || !anything) return <MapFallback located={anything} pins={pins} />;

  return (
    <div className={styles.providerFrame} data-map-provider="google">
      <div aria-label="Trip map" className={styles.canvas} ref={containerRef} role="application" />
      {map ? (
        <div className={styles.traffic}><span aria-hidden="true">Traffic</span><Switch checked={traffic} label="Traffic" onChange={setTraffic} /></div>
      ) : <div className={styles.mapLoading}><LocateFixed aria-hidden="true" size={22} /><strong>Loading the map</strong></div>}
    </div>
  );
}

/** Where the map would be: what it would show, and why it does not. */
function MapFallback({ pins, located }: { pins: readonly MapPin[]; located: boolean }) {
  return (
    <div className={styles.providerFrame} data-map-provider="fallback">
      <div aria-label={located ? "The map could not load" : "Nothing on the map yet"} className={styles.fallbackMapCanvas} role="img">
        {pins.slice(0, 12).map((pin, index) => (
          <span className={cx(styles.pin, !pin.label && styles.pinDot, styles.fallbackPin, pin.next && styles.pinNext)} key={pin.id} style={{ left: `${20 + (index * 19) % 62}%`, top: `${64 - (index * 13) % 43}%` }}>{pin.label}</span>
        ))}
        <div className={styles.fallbackNotice}>
          {located ? <CloudOff aria-hidden="true" size={18} /> : <LocateFixed aria-hidden="true" size={18} />}
          <span>
            <strong>{located ? "The map could not load" : "Not on the map yet"}</strong>
            <small>{located ? "Your places are saved" : "Add a location to see it here"}</small>
          </span>
        </div>
      </div>
    </div>
  );
}
