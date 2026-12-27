"use client";

import Image from "next/image";
import { Globe2, MapPin, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import type { GeoJSONSource, Map as MapLibreMap, StyleSpecification } from "maplibre-gl";
import { useEffect, useMemo, useRef, useState } from "react";

import { arcFeatureCollection, destinationFeatureCollection, facing } from "./map-geometry";
import { getMapDestination, getMapTrip, type MapDestination, type MapTrip } from "./map-data";
import styles from "./maps.module.css";
import { Button, cx } from "../../kit";

type GlobeStatus = "loading" | "ready" | "error";

const EUROPE_CAMERA = { center: [11, 45] as [number, number], zoom: 1.8, pitch: 12, bearing: 0 };
const COMPACT_EUROPE_CAMERA = { center: [11, 34] as [number, number], zoom: 2.35, pitch: 8, bearing: 0 };
/** Where the globe faces when no trip has a place yet. Zoom is told as it looks from this latitude. */
const DASHBOARD_CENTER: [number, number] = [9, 40];
const DASHBOARD_MIN_ZOOM = 0.4;
const DASHBOARD_MAX_ZOOM = 8;
const DASHBOARD_MIN_MAP_ZOOM = -1;
const DASHBOARD_MAX_MAP_ZOOM = 8.6;
const DASHBOARD_MIN_LATITUDE = -55;
const DASHBOARD_MAX_LATITUDE = 72;
const DEFAULT_SATELLITE_TILES = "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg";

function defaultCamera(width: number) {
  return width < 640 ? COMPACT_EUROPE_CAMERA : EUROPE_CAMERA;
}

/**
 * The zoom at which the globe looks this many pixels across. MapLibre's camera
 * hangs one and a half screens above the ground, so a ball looks smaller than it
 * is, and more so in a low header.
 */
function zoomForDiameter(diameter: number, height: number) {
  const seen = diameter / 2;
  const camera = Math.max(1, height) * 1.5;
  const radius = (seen * (seen + Math.hypot(seen, camera))) / camera;
  return Math.log2((radius * 2 * Math.PI * Math.cos(DASHBOARD_CENTER[1] * Math.PI / 180)) / 512);
}

/**
 * How wide the globe is, by where it is: rising from the foot of a header under
 * its words, filling a phone held upright, all of it in view beside a list.
 */
function globeDiameter({ clientWidth: width, clientHeight: height }: HTMLElement, headroom: number) {
  if (headroom) return Math.min(width * 1.04, (height - headroom) * 1.75);
  if (height < 520) return Math.min(width * 1.05, height * 1.25);
  return width < height ? Math.min(width * 1.25, height * 0.8) : height * 0.9;
}

/** `headroom` is what a header's words need above the globe. */
function dashboardCamera(element: HTMLElement, home: [number, number], headroom: number) {
  const zoom = clampDashboardZoom(zoomForDiameter(globeDiameter(element, headroom), element.clientHeight));
  // Only the upper half of a rising globe shows, so what matters goes above its middle.
  const latitude = clampDashboardLatitude(home[1] - (headroom ? 26 : 0));
  return { center: [home[0], latitude] as [number, number], zoom: dashboardMapZoom(zoom, latitude), pitch: 0, bearing: 0 };
}

function dashboardPadding(element: HTMLElement, headroom: number) {
  const height = element.clientHeight;
  const top = headroom ? headroom * 2 + globeDiameter(element, headroom) - height : height < 520 ? height * 0.66 : 0;
  return { top: Math.max(0, Math.round(top)), right: 0, bottom: 0, left: 0 };
}

function clampDashboardLatitude(latitude: number) {
  return Math.min(DASHBOARD_MAX_LATITUDE, Math.max(DASHBOARD_MIN_LATITUDE, latitude));
}

function clampDashboardZoom(zoom: number) {
  return Math.min(DASHBOARD_MAX_ZOOM, Math.max(DASHBOARD_MIN_ZOOM, zoom));
}

function dashboardZoomAdjustment(latitude: number) {
  const referenceScale = Math.cos(DASHBOARD_CENTER[1] * Math.PI / 180);
  const latitudeScale = Math.cos(clampDashboardLatitude(latitude) * Math.PI / 180);
  return Math.log2(latitudeScale / referenceScale);
}

function dashboardApparentZoom(mapZoom: number, latitude: number) {
  return mapZoom - dashboardZoomAdjustment(latitude);
}

function dashboardMapZoom(apparentZoom: number, latitude: number) {
  return apparentZoom + dashboardZoomAdjustment(latitude);
}

function dashboardWheelZoomDelta(event: WheelEvent) {
  const deltaUnit = event.deltaMode === 1 ? 40 : event.deltaMode === 2 ? 800 : 1;
  return Math.max(-0.35, Math.min(0.35, (-event.deltaY * deltaUnit) / 520));
}

function satelliteGlobeStyle(tilesUrl: string): StyleSpecification {
  return {
    version: 8,
    sources: {
      satellite: {
        type: "raster",
        tiles: [tilesUrl],
        tileSize: 256,
        minzoom: 0,
        maxzoom: 13,
        attribution: '<a href="https://maps.eox.at/" target="_blank" rel="noreferrer">EOX Sentinel-2 cloudless</a>',
      },
    },
    layers: [
      { id: "space", type: "background", paint: { "background-color": "#0b4f71" } },
      {
        id: "satellite",
        type: "raster",
        source: "satellite",
        paint: { "raster-saturation": 0.18, "raster-contrast": 0.1, "raster-fade-duration": 180 },
      },
    ],
  };
}

function supportsReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function supportsWebGl() {
  const canvas = document.createElement("canvas");
  return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
}

function setTripData(map: MapLibreMap, trips: readonly MapTrip[], selectedTripId: string) {
  (map.getSource("trippy-destinations") as GeoJSONSource | undefined)?.setData(destinationFeatureCollection(trips, selectedTripId));
  (map.getSource("trippy-arcs") as GeoJSONSource | undefined)?.setData(arcFeatureCollection(trips, selectedTripId));
}

export function MapLibreGlobe({
  selectedTripId,
  selectedDestinationId,
  trips,
  forceFallback = false,
  fallbackReason = "provider",
  dashboardMode = false,
  still = false,
  headroom = 0,
  onSelectDestination,
}: {
  selectedTripId: string;
  selectedDestinationId: string | null;
  trips: readonly MapTrip[];
  forceFallback?: boolean;
  fallbackReason?: "provider" | "unlocated";
  dashboardMode?: boolean;
  /** A picture behind a trip's name: it cannot be turned, and it says nothing when it fails. */
  still?: boolean;
  /** For a globe that rises under a page's title: how far down it starts. Changing it moves the camera. */
  headroom?: number;
  onSelectDestination: (destination: MapDestination) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const onSelectRef = useRef(onSelectDestination);
  const headroomRef = useRef(headroom);
  const home = useMemo(() => facing(trips) ?? DASHBOARD_CENTER, [trips]);
  const [status, setStatus] = useState<GlobeStatus>("loading");
  const [zoom, setZoom] = useState<number | null>(null);
  const [cameraState, setCameraState] = useState({ center: "", pitch: "0.00", bearing: "0.00" });
  const styleUrl = process.env.NEXT_PUBLIC_MAPLIBRE_STYLE_URL;
  const satelliteTilesUrl = process.env.NEXT_PUBLIC_MAPLIBRE_SATELLITE_TILES_URL || DEFAULT_SATELLITE_TILES;
  const mapStyle = useMemo(
    () => styleUrl || satelliteGlobeStyle(satelliteTilesUrl),
    [satelliteTilesUrl, styleUrl],
  );

  useEffect(() => {
    onSelectRef.current = onSelectDestination;
  }, [onSelectDestination]);

  useEffect(() => {
    if (forceFallback || !containerRef.current) {
      setStatus(forceFallback ? "error" : "loading");
      return;
    }

    let cancelled = false;
    let styleLoaded = false;
    let failed = false;
    let loadTimer: ReturnType<typeof setTimeout> | null = null;
    let removeDashboardSpinHandlers: (() => void) | null = null;
    let removeDashboardZoomHandlers: (() => void) | null = null;
    let dashboardResizeObserver: ResizeObserver | null = null;

    void import("maplibre-gl").then((maplibre) => {
      if (cancelled || !containerRef.current) return;
      if (!supportsWebGl()) {
        setStatus("error");
        return;
      }

      const initialCamera = dashboardMode ? dashboardCamera(containerRef.current, home, headroomRef.current) : defaultCamera(containerRef.current.clientWidth);
      const initialPadding = dashboardMode ? dashboardPadding(containerRef.current, headroomRef.current) : undefined;
      const map = new maplibre.Map({
        container: containerRef.current,
        style: mapStyle,
        center: initialCamera.center,
        zoom: initialCamera.zoom,
        pitch: initialCamera.pitch,
        bearing: initialCamera.bearing,
        minZoom: dashboardMode ? DASHBOARD_MIN_MAP_ZOOM : 0.7,
        maxZoom: dashboardMode ? DASHBOARD_MAX_MAP_ZOOM : 8,
        maxTileCacheSize: dashboardMode ? 1024 : null,
        maxTileCacheZoomLevels: dashboardMode ? 8 : 5,
        fadeDuration: dashboardMode ? 120 : 300,
        dragPan: !dashboardMode,
        dragRotate: true,
        doubleClickZoom: !dashboardMode,
        keyboard: true,
        scrollZoom: !dashboardMode,
        touchZoomRotate: true,
        transformCameraUpdate: dashboardMode
          ? ({ center, zoom }) => {
              const constrainedLatitude = clampDashboardLatitude(center.lat);
              const apparentZoom = dashboardApparentZoom(zoom, center.lat);
              const constrainedZoom = clampDashboardZoom(apparentZoom);
              const centerChanged = Math.abs(constrainedLatitude - center.lat) > 0.0001;
              const zoomChanged = Math.abs(constrainedZoom - apparentZoom) > 0.001;
              if (!centerChanged && !zoomChanged) return {};
              const update: { center?: ReturnType<typeof maplibre.LngLat.convert>; zoom?: number } = {};
              if (centerChanged) update.center = maplibre.LngLat.convert([center.lng, constrainedLatitude]);
              update.zoom = dashboardMapZoom(constrainedZoom, constrainedLatitude);
              return update;
            }
          : null,
        maxPitch: dashboardMode ? 45 : 60,
        minPitch: 0,
        attributionControl: { compact: true },
        canvasContextAttributes: { antialias: true },
      });
      if (initialPadding) map.setPadding(initialPadding);
      mapRef.current = map;
      if (dashboardMode) {
        const resizeTarget = containerRef.current;
        dashboardResizeObserver = new ResizeObserver(() => {
          // On its way somewhere, it takes the new padding along itself.
          if (map.isEasing()) return;
          const padding = dashboardPadding(resizeTarget, headroomRef.current);
          // Nobody has turned the one in a header, so it can simply fit again.
          if (headroomRef.current) map.jumpTo({ ...dashboardCamera(resizeTarget, home, headroomRef.current), padding });
          else map.setPadding(padding);
        });
        dashboardResizeObserver.observe(resizeTarget);
      }

      // A slow style load is not a failed one. Initialisation can take ten
      // seconds or more on a loaded machine, and the old 12s cutoff called
      // that an error. Giving up has to tear the map down: rendering the
      // fallback unmounts the container the canvas lives in, so a map left
      // running is orphaned. It later fires styledata, flips status back to
      // "ready", and remounts an empty container with no canvas in it.
      const giveUp = () => {
        if (styleLoaded || failed) return;
        failed = true;
        map.remove();
        if (mapRef.current === map) mapRef.current = null;
        setStatus("error");
      };

      loadTimer = setTimeout(giveUp, 45000);

      map.on("styledata", () => {
        if (cancelled || failed || styleLoaded) return;
        styleLoaded = true;
        if (loadTimer) clearTimeout(loadTimer);

        map.setProjection({ type: "globe" });
        if (dashboardMode) {
          map.setMinZoom(DASHBOARD_MIN_MAP_ZOOM);
          map.setMaxZoom(DASHBOARD_MAX_MAP_ZOOM);
        }
        map.setSky(dashboardMode ? {
          "sky-color": "#0b4f71",
          "horizon-color": "#5fa9c9",
          "fog-color": "#bfe0ee",
          "fog-ground-blend": 0.18,
          "horizon-fog-blend": 0.13,
          "sky-horizon-blend": 0.34,
          "atmosphere-blend": 0.76,
        } : { "atmosphere-blend": 0.78 });
        if (dashboardMode && map.getLayer("satellite")) {
          map.setPaintProperty("satellite", "raster-saturation", 0.14);
          map.setPaintProperty("satellite", "raster-hue-rotate", -4);
          map.setPaintProperty("satellite", "raster-contrast", 0.12);
          map.setPaintProperty("satellite", "raster-brightness-min", 0.16);
          map.setPaintProperty("satellite", "raster-brightness-max", 0.99);
          map.setPaintProperty("satellite", "raster-fade-duration", 180);
        }
        if (map.getLayer("background")) map.setPaintProperty("background", "background-color", "#dcebed");
        if (map.getLayer("countries-fill")) map.setPaintProperty("countries-fill", "fill-color", "#b8d3b6");
        if (map.getLayer("crimea-fill")) map.setPaintProperty("crimea-fill", "fill-color", "#b8d3b6");
        if (map.getLayer("coastline")) map.setPaintProperty("coastline", "line-color", "#5f9da8");
        if (map.getLayer("countries-boundary")) map.setPaintProperty("countries-boundary", "line-opacity", 0.72);
        if (map.getLayer("geolines")) map.setPaintProperty("geolines", "line-color", "#7faeb7");
        if (map.getLayer("geolines")) map.setPaintProperty("geolines", "line-opacity", 0.5);
        if (map.getLayer("countries-label")) map.setPaintProperty("countries-label", "text-color", "#31515f");
        map.addSource("trippy-arcs", { type: "geojson", data: arcFeatureCollection(trips, selectedTripId) });
        map.addSource("trippy-destinations", { type: "geojson", data: destinationFeatureCollection(trips, selectedTripId) });
        map.addLayer({
          id: "trippy-trip-arcs",
          type: "line",
          source: "trippy-arcs",
          paint: {
            "line-color": "#f8ffff",
            "line-opacity": 0.88,
            "line-width": 2,
            "line-dasharray": [2, 2],
          },
        });
        map.addLayer({
          id: "trippy-destination-glow",
          type: "circle",
          source: "trippy-destinations",
          paint: {
            "circle-radius": ["case", ["get", "active"], 13, 8],
            "circle-color": "#dff1f1",
            "circle-opacity": ["case", ["get", "active"], 0.34, 0.08],
            "circle-blur": 0.35,
          },
        });
        map.addLayer({
          id: "trippy-destination-points",
          type: "circle",
          source: "trippy-destinations",
          paint: {
            "circle-radius": ["case", ["get", "active"], 7, 5],
            "circle-color": ["case", ["get", "here"], "#f07a2b", "#0c6d97"],
            "circle-opacity": 1,
            "circle-stroke-color": "#ffffff",
            "circle-stroke-width": ["case", ["get", "active"], 3, 2],
          },
        });
        map.addLayer({
          id: "trippy-destination-labels",
          type: "symbol",
          source: "trippy-destinations",
          filter: ["==", ["get", "active"], true],
          layout: {
            "text-field": ["get", "name"],
            "text-size": 12,
            "text-offset": [0, 1.35],
            "text-anchor": "top",
            "text-allow-overlap": false,
          },
          paint: {
            "text-color": "#ffffff",
            "text-halo-color": "#15363c",
            "text-halo-width": 2,
          },
        });

        map.on("click", (event) => {
          // A dot is small and a finger is not: the nearest one it touched.
          const { x, y } = event.point;
          const away = (feature: { geometry: GeoJSON.Geometry }) => {
            const at = map.project((feature.geometry as GeoJSON.Point).coordinates as [number, number]);
            return Math.hypot(at.x - x, at.y - y);
          };
          const touched = map.queryRenderedFeatures([[x - 18, y - 18], [x + 18, y + 18]], { layers: ["trippy-destination-points"] });
          const id = touched.sort((a, b) => away(a) - away(b))[0]?.properties?.id;
          if (typeof id !== "string") return;
          const destination = getMapDestination(id, trips);
          if (destination) onSelectRef.current(destination);
        });
        map.on("mouseenter", "trippy-destination-points", () => { map.getCanvas().style.cursor = "pointer"; });
        map.on("mouseleave", "trippy-destination-points", () => { map.getCanvas().style.cursor = "grab"; });
        map.getCanvas().style.cursor = "grab";
        const syncCameraDataset = () => {
          const provider = map.getContainer().closest<HTMLElement>("[data-map-provider]");
          if (!provider) return;
          const center = map.getCenter();
          provider.dataset.mapCenter = `${center.lng.toFixed(4)},${center.lat.toFixed(4)}`;
          provider.dataset.mapMercatorZoom = map.getZoom().toFixed(4);
          provider.dataset.mapZoom = dashboardMode ? dashboardApparentZoom(map.getZoom(), center.lat).toFixed(2) : map.getZoom().toFixed(2);
          provider.dataset.mapPitch = map.getPitch().toFixed(2);
          provider.dataset.mapBearing = map.getBearing().toFixed(2);
        };
        const updateCameraState = () => {
          const center = map.getCenter();
          syncCameraDataset();
          setCameraState({
            center: `${center.lng.toFixed(4)},${center.lat.toFixed(4)}`,
            pitch: map.getPitch().toFixed(2),
            bearing: map.getBearing().toFixed(2),
          });
        };
        let dashboardSpinActive = false;
        let dashboardWheelTargetZoom: number | null = null;
        if (dashboardMode) {
          const canvas = map.getCanvas();
          let wheelFrame: number | null = null;
          let wheelDelta = 0;
          let activePointerId: number | null = null;
          let startX = 0;
          let startY = 0;
          let startLongitude = 0;
          let startLatitude = DASHBOARD_CENTER[1];
          let pendingLongitude = 0;
          let pendingLatitude = DASHBOARD_CENTER[1];
          let horizontalDistance = 0;
          let verticalDistance = 0;
          let dragThreshold = 3;
          let spinFrame: number | null = null;

          const applyDashboardApparentZoom = (targetZoom: number, duration: number) => {
            const center = map.getCenter();
            const constrainedZoom = clampDashboardZoom(targetZoom);
            dashboardWheelTargetZoom = constrainedZoom;
            const camera = {
              zoom: dashboardMapZoom(constrainedZoom, center.lat),
              padding: dashboardPadding(map.getContainer(), headroomRef.current),
            };
            if (supportsReducedMotion() || duration <= 0) map.jumpTo(camera);
            else map.easeTo({ ...camera, duration, essential: false });
          };

          const applyWheelZoom = () => {
            wheelFrame = null;
            if (Math.abs(wheelDelta) < 0.001) {
              wheelDelta = 0;
              return;
            }
            const center = map.getCenter();
            const currentZoom = dashboardWheelTargetZoom ?? dashboardApparentZoom(map.getZoom(), center.lat);
            const targetZoom = clampDashboardZoom(currentZoom + wheelDelta);
            wheelDelta = 0;
            applyDashboardApparentZoom(targetZoom, 180);
          };

          const handleWheelZoom = (event: WheelEvent) => {
            if (event.defaultPrevented || event.deltaY === 0) return;
            event.preventDefault();
            event.stopPropagation();
            wheelDelta += dashboardWheelZoomDelta(event);
            if (wheelFrame === null) wheelFrame = window.requestAnimationFrame(applyWheelZoom);
          };

          const handleDoubleClickZoom = (event: MouseEvent) => {
            if (event.defaultPrevented) return;
            event.preventDefault();
            event.stopPropagation();
            const center = map.getCenter();
            const currentZoom = dashboardApparentZoom(map.getZoom(), center.lat);
            applyDashboardApparentZoom(currentZoom + (event.shiftKey ? -0.5 : 0.5), 260);
          };

          const applyPendingOrbit = () => {
            spinFrame = null;
            map.jumpTo({
              center: [pendingLongitude, pendingLatitude],
            });
            syncCameraDataset();
          };

          const finishSpin = (event: PointerEvent) => {
            if (event.pointerId !== activePointerId) return;
            if (spinFrame !== null) {
              window.cancelAnimationFrame(spinFrame);
              spinFrame = null;
            }
            activePointerId = null;
            canvas.style.cursor = "grab";
            if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
            if (Math.hypot(horizontalDistance, verticalDistance) >= dragThreshold) {
              map.jumpTo({
                center: [pendingLongitude, pendingLatitude],
              });
            }
            dashboardSpinActive = false;
            updateCameraState();
          };
          const startSpin = (event: PointerEvent) => {
            if (!event.isPrimary || event.button !== 0) {
              if (activePointerId !== null && canvas.hasPointerCapture(activePointerId)) {
                canvas.releasePointerCapture(activePointerId);
              }
              activePointerId = null;
              if (spinFrame !== null) {
                window.cancelAnimationFrame(spinFrame);
                spinFrame = null;
              }
              dashboardSpinActive = false;
              horizontalDistance = 0;
              verticalDistance = 0;
              canvas.style.cursor = "grab";
              updateCameraState();
              return;
            }
            activePointerId = event.pointerId;
            dashboardSpinActive = true;
            startX = event.clientX;
            startY = event.clientY;
            const center = map.getCenter();
            startLongitude = center.lng;
            startLatitude = center.lat;
            pendingLongitude = startLongitude;
            pendingLatitude = startLatitude;
            horizontalDistance = 0;
            verticalDistance = 0;
            dragThreshold = event.pointerType === "mouse" ? 3 : 10;
            canvas.setPointerCapture(event.pointerId);
            canvas.style.cursor = "grabbing";
          };
          const spin = (event: PointerEvent) => {
            if (event.pointerId !== activePointerId) return;
            horizontalDistance = event.clientX - startX;
            verticalDistance = event.clientY - startY;
            if (Math.hypot(horizontalDistance, verticalDistance) < dragThreshold) return;
            const apparentZoom = dashboardApparentZoom(map.getZoom(), map.getCenter().lat);
            const degreesPerPixel = 360 / (512 * (2 ** apparentZoom));
            pendingLongitude = startLongitude - (horizontalDistance * degreesPerPixel);
            pendingLatitude = clampDashboardLatitude(startLatitude + (verticalDistance * degreesPerPixel));
            if (spinFrame === null) spinFrame = window.requestAnimationFrame(applyPendingOrbit);
          };

          canvas.addEventListener("pointerdown", startSpin, true);
          canvas.addEventListener("pointermove", spin, true);
          canvas.addEventListener("pointerup", finishSpin, true);
          canvas.addEventListener("pointercancel", finishSpin, true);
          canvas.addEventListener("wheel", handleWheelZoom, { capture: true, passive: false });
          canvas.addEventListener("dblclick", handleDoubleClickZoom, true);
          removeDashboardSpinHandlers = () => {
            if (spinFrame !== null) window.cancelAnimationFrame(spinFrame);
            canvas.removeEventListener("pointerdown", startSpin, true);
            canvas.removeEventListener("pointermove", spin, true);
            canvas.removeEventListener("pointerup", finishSpin, true);
            canvas.removeEventListener("pointercancel", finishSpin, true);
          };
          removeDashboardZoomHandlers = () => {
            if (wheelFrame !== null) window.cancelAnimationFrame(wheelFrame);
            canvas.removeEventListener("wheel", handleWheelZoom, true);
            canvas.removeEventListener("dblclick", handleDoubleClickZoom, true);
          };
        }
        setZoom(dashboardMode ? dashboardApparentZoom(map.getZoom(), map.getCenter().lat) : map.getZoom());
        map.on("zoom", () => {
          setZoom(dashboardMode ? clampDashboardZoom(dashboardApparentZoom(map.getZoom(), map.getCenter().lat)) : map.getZoom());
          if (dashboardMode) syncCameraDataset();
        });
        map.on("zoomend", () => {
          if (!dashboardMode) return;
          dashboardWheelTargetZoom = null;
          const center = map.getCenter();
          const apparentZoom = dashboardApparentZoom(map.getZoom(), center.lat);
          const constrainedZoom = clampDashboardZoom(apparentZoom);
          if (Math.abs(constrainedZoom - apparentZoom) > 0.001) {
            map.jumpTo({ zoom: dashboardMapZoom(constrainedZoom, center.lat) });
            return;
          }
          map.setPadding(dashboardPadding(map.getContainer(), headroomRef.current));
        });
        updateCameraState();
        map.on("moveend", () => {
          if (!dashboardSpinActive) updateCameraState();
        });
        setStatus("ready");
      });

      // A genuine failure before the style loads is terminal; a single bad
      // tile afterwards is not worth throwing the whole globe away for.
      map.on("error", () => {
        if (!styleLoaded) giveUp();
      });
    }).catch(() => setStatus("error"));

    return () => {
      cancelled = true;
      if (loadTimer) clearTimeout(loadTimer);
      removeDashboardSpinHandlers?.();
      removeDashboardZoomHandlers?.();
      dashboardResizeObserver?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [dashboardMode, forceFallback, home, mapStyle, trips]);

  // From a page's header to the whole screen, or back: the same globe, seen anew.
  useEffect(() => {
    if (headroomRef.current === headroom) return;
    headroomRef.current = headroom;
    const map = mapRef.current;
    if (!map) return;
    map.resize();
    const camera = { ...dashboardCamera(map.getContainer(), home, headroom), padding: dashboardPadding(map.getContainer(), headroom) };
    if (supportsReducedMotion()) map.jumpTo(camera);
    else map.easeTo({ ...camera, duration: 700, essential: false });
  }, [headroom, home]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || status !== "ready") return;
    setTripData(map, trips, selectedTripId);

    if (dashboardMode) return;

    const destinations = getMapTrip(selectedTripId, trips).destinations.filter(
      (destination): destination is MapDestination & { coordinates: [number, number] } => Boolean(destination.coordinates),
    );
    if (!destinations.length) return;
    const longitude = destinations.reduce((sum, destination) => sum + destination.coordinates[0], 0) / destinations.length;
    const latitude = destinations.reduce((sum, destination) => sum + destination.coordinates[1], 0) / destinations.length;
    const camera = { center: [longitude, latitude] as [number, number], zoom: destinations.length === 1 ? 2.6 : 2.2, pitch: 16, bearing: 0 };
    if (supportsReducedMotion()) map.jumpTo(camera);
    else map.easeTo({ ...camera, duration: 1100, essential: false });
  }, [dashboardMode, selectedTripId, status, trips]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || status !== "ready" || !selectedDestinationId) return;
    const destination = getMapDestination(selectedDestinationId, trips);
    if (!destination?.coordinates) return;
    const currentApparentZoom = dashboardMode
      ? dashboardApparentZoom(map.getZoom(), map.getCenter().lat)
      : map.getZoom();
    // Close enough to tell the city's neighbours apart, never further out.
    const destinationApparentZoom = Math.min(DASHBOARD_MAX_ZOOM, Math.max(currentApparentZoom, dashboardMode ? zoomForDiameter(globeDiameter(map.getContainer(), headroomRef.current), map.getContainer().clientHeight) + 0.7 : 0));
    const camera = dashboardMode
      ? (() => {
          const focusCenter: [number, number] = [destination.coordinates[0], clampDashboardLatitude(destination.coordinates[1])];
          return {
            center: focusCenter,
            zoom: dashboardMapZoom(destinationApparentZoom, focusCenter[1]),
            pitch: map.getPitch(),
            bearing: map.getBearing(),
            padding: dashboardPadding(map.getContainer(), headroomRef.current),
          };
        })()
      : { center: Array.from(destination.coordinates) as [number, number], zoom: 4.4, pitch: 20, bearing: 0 };
    if (supportsReducedMotion()) map.jumpTo(camera);
    else map.easeTo({ ...camera, duration: 900, essential: false });
  }, [dashboardMode, selectedDestinationId, status, trips]);

  const resetCamera = () => {
    const map = mapRef.current;
    if (!map) return;
    const camera = dashboardMode
      ? {
          ...dashboardCamera(map.getContainer(), home, headroom),
          padding: dashboardPadding(map.getContainer(), headroom),
        }
      : defaultCamera(map.getContainer().clientWidth);
    if (supportsReducedMotion()) map.jumpTo(camera);
    else map.easeTo({ ...camera, duration: 900, essential: false });
  };

  const changeZoom = (delta: number) => {
    const map = mapRef.current;
    if (!map) return;
    if (!dashboardMode) {
      if (delta > 0) map.zoomIn({ duration: supportsReducedMotion() ? 0 : 300 });
      else map.zoomOut({ duration: supportsReducedMotion() ? 0 : 300 });
      return;
    }
    const center = map.getCenter();
    const currentApparentZoom = dashboardApparentZoom(map.getZoom(), center.lat);
    const target = Math.min(DASHBOARD_MAX_ZOOM, Math.max(DASHBOARD_MIN_ZOOM, currentApparentZoom + delta));
    map.easeTo({
      zoom: dashboardMapZoom(target, center.lat),
      padding: dashboardPadding(map.getContainer(), headroom),
      duration: supportsReducedMotion() ? 0 : 360,
      essential: false,
    });
  };

  if (still && (forceFallback || status === "error")) return null;
  if (forceFallback || status === "error") {
    return (
      <GlobeFallback
        dashboardMode={dashboardMode}
        onSelectDestination={onSelectDestination}
        reason={fallbackReason}
        selectedTripId={selectedTripId}
        trips={trips}
      />
    );
  }

  return (
    <div
      className={cx(styles.providerFrame, dashboardMode && styles.dashboardGlobeProvider, still && styles.still)}
      data-dashboard-mode={dashboardMode ? "true" : "false"}
      data-dashboard-latitude-range={dashboardMode ? `${DASHBOARD_MIN_LATITUDE}:${DASHBOARD_MAX_LATITUDE}` : ""}
      data-map-max-zoom={dashboardMode ? DASHBOARD_MAX_ZOOM : 8}
      data-map-min-zoom={dashboardMode ? DASHBOARD_MIN_ZOOM : 0.7}
      data-map-bearing={cameraState.bearing}
      data-map-center={cameraState.center}
      data-map-pitch={cameraState.pitch}
      data-map-provider="maplibre"
      data-map-status={status}
      data-map-zoom={zoom?.toFixed(2) ?? ""}
      data-selected-destination={selectedDestinationId ?? ""}
      data-selected-trip={selectedTripId}
    >
      <div aria-label="Interactive trip globe. Drag in any direction to orbit, and scroll to zoom." className={styles.maplibreCanvas} ref={containerRef} role="application" />
      {status === "loading" ? <div className={styles.mapLoading}><Globe2 aria-hidden="true" size={22} /><strong>Loading the globe</strong></div> : null}
      {dashboardMode ? (
        <div className={styles.dashboardMapControls}>
          <div aria-label="Globe zoom" className={styles.globeZoomControl} role="group">
            <button disabled={zoom !== null && zoom >= DASHBOARD_MAX_ZOOM - 0.01} onClick={() => changeZoom(0.5)} title="Zoom globe in" type="button"><ZoomIn aria-hidden="true" size={18} /><span className={styles.controlLabel}>Zoom globe in</span></button>
            <button disabled={zoom !== null && zoom <= DASHBOARD_MIN_ZOOM + 0.01} onClick={() => changeZoom(-0.5)} title="Zoom globe out" type="button"><ZoomOut aria-hidden="true" size={18} /><span className={styles.controlLabel}>Zoom globe out</span></button>
            <button onClick={resetCamera} title="Reset globe view" type="button"><RotateCcw aria-hidden="true" size={17} /><span className={styles.controlLabel}>Reset globe view</span></button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function GlobeFallback({
  dashboardMode,
  selectedTripId,
  trips,
  onSelectDestination,
  reason,
}: {
  dashboardMode: boolean;
  selectedTripId: string;
  trips: readonly MapTrip[];
  onSelectDestination: (destination: MapDestination) => void;
  reason: "provider" | "unlocated";
}) {
  const trip = getMapTrip(selectedTripId, trips);

  return (
    <div className={cx(styles.globeFallback, dashboardMode && styles.dashboardGlobeFallback)} data-map-provider="maplibre-fallback">
      <Image alt="Satellite overview of Europe" fill sizes="100vw" src="/trippy/globe-europe.png" />
      <div className={styles.fallbackMessage}>
        <h3>{trip.title}</h3>
        <p>{reason === "unlocated" ? "These places are not on the map yet. Add their location to see them." : "The globe could not load here. Your places are still below."}</p>
        <div className={styles.fallbackDestinations}>
          {trip.destinations.map((destination) => (
            <Button icon={MapPin} key={destination.id} onClick={() => onSelectDestination(destination)} variant="secondary">{destination.name}</Button>
          ))}
        </div>
      </div>
    </div>
  );
}
