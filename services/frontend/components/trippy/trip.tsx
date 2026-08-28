"use client";

import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Download,
  ExternalLink,
  ListChecks,
  Map,
  MapPin,
  MoreVertical,
  Pencil,
  Plus,
  Printer,
  Route,
  Save,
  ScanSearch,
  Search,
  Share2,
  Ticket,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import type { CSSProperties, FormEvent } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { DestinationCandidate, MapsUrlVerification, TimelineItem, TripDestination, TripMapDataResponse, TripOverviewResponse, TripPlace, TripPlaceCategory } from "../../types";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { buildPrimaryTimelineAction, buildTimelineActionRows, buildTimelineWindowNote } from "../../lib/timeline-action-language";
import { normalizeCoordinate, normalizeCoordinatePair } from "../../lib/coordinates";
import { GoogleTripMap } from "./maps/google-trip-map";
import { GooglePlaceAutocomplete, type GooglePlaceSelection } from "./maps/google-place-autocomplete";
import styles from "./styles.module.css";
import { timelineDate, timelineLocation, timelineTime, tripDateRange, tripMapDataToPlaces, tripStatus } from "./data";
import { formatRequestError, RequestSurface } from "./common";
import { PlaceIcon, TravelIcon } from "./travel-components";
import { Badge, Button, LinkButton, Shell } from "./ui";

const categories: TripPlaceCategory[] = [
  "city",
  "airport",
  "station",
  "hotel",
  "venue",
  "restaurant",
  "activity",
  "other",
];

const compactListLimit = 5;

type DestinationEntryMode = "saved" | "google" | "url" | "manual";
type PlaceEntryMode = "google" | "url" | "manual";

function EntryModeSwitch<T extends string>({
  label,
  modes,
  onChange,
  value,
}: {
  label: string;
  modes: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
  value: T;
}) {
  return (
    <div aria-label={label} className={styles.entryModeSwitch} role="radiogroup">
      {modes.map((mode) => (
        <button
          aria-checked={value === mode.value}
          key={mode.value}
          onClick={() => onChange(mode.value)}
          role="radio"
          type="button"
        >
          {mode.label}
        </button>
      ))}
    </div>
  );
}

const dayHeadingFormatter = new Intl.DateTimeFormat("en", {
  weekday: "long",
  month: "short",
  day: "numeric",
});

const dateKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const guideTimeFormatter = new Intl.DateTimeFormat("en", {
  hour: "2-digit",
  minute: "2-digit",
});

function timelineAnchor(item: TimelineItem) {
  return item.be_there_at || item.start_at || item.end_at;
}

function timelineDisplayAnchor(item: TimelineItem) {
  return timelineAnchor(item) || item.display_anchor_at;
}

function guideSummaryTime(item: { be_there_at: string | null; start_at: string | null; end_at: string | null }) {
  const value = item.be_there_at || item.start_at || item.end_at;
  return value ? guideTimeFormatter.format(new Date(value)) : "Time open";
}

type TimelineDisplayEntry = {
  key: string;
  kind: "item" | "travel_leg";
  primary: TimelineItem;
  secondary?: TimelineItem;
  gapSource: TimelineItem;
};

function isTravelDeparture(item: TimelineItem) {
  return item.occurrence_kind === "departure" && ["flight", "train", "bus"].includes(item.type);
}

function isMatchingArrival(departure: TimelineItem, candidate: TimelineItem | undefined) {
  return Boolean(
    candidate &&
    departure.plan &&
    candidate.plan === departure.plan &&
    candidate.occurrence_kind === "arrival" &&
    candidate.sequence === departure.sequence + 1,
  );
}

function buildTimelineEntries(items: TimelineItem[]) {
  const entries: TimelineDisplayEntry[] = [];
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    const next = items[index + 1];
    if (isTravelDeparture(item) && isMatchingArrival(item, next)) {
      entries.push({
        key: `${item.plan}:${item.sequence}`,
        kind: "travel_leg",
        primary: item,
        secondary: next,
        gapSource: next ?? item,
      });
      index += 1;
      continue;
    }

    entries.push({
      key: item.id,
      kind: "item",
      primary: item,
      gapSource: item,
    });
  }
  return entries;
}

/**
 * Where the current moment sits in the timeline. Gaps are drawn at a height
 * proportional to their duration, so when now falls inside one it is placed at
 * the real fraction through it rather than merely between two items.
 */
type NowPlacement =
  | { kind: "before" }
  | { kind: "gap"; entryKey: string; fraction: number }
  | { kind: "after"; entryKey: string }
  | { kind: "tail" }
  | null;

function itemStartMs(item: TimelineItem) {
  const value = item.start_at || item.be_there_at;
  return value ? new Date(value).getTime() : null;
}

function itemEndMs(item: TimelineItem) {
  const value = item.end_at || item.start_at;
  return value ? new Date(value).getTime() : null;
}

function resolveNowPlacement(entries: TimelineDisplayEntry[], now: number): NowPlacement {
  const timed = entries.filter((entry) => itemStartMs(entry.primary) !== null);
  if (!timed.length) return null;

  const firstStart = itemStartMs(timed[0].primary);
  if (firstStart !== null && now < firstStart) return { kind: "before" };

  for (let index = 0; index < timed.length; index += 1) {
    const entry = timed[index];
    const source = entry.gapSource;
    const end = itemEndMs(source);
    const start = itemStartMs(entry.primary);

    // Inside the item's own span: sit right under it rather than in a gap.
    if (start !== null && end !== null && now >= start && now < end) {
      return { kind: "after", entryKey: entry.key };
    }

    const minutes = source.gap_after?.minutes ?? null;
    if (end === null || minutes === null || minutes <= 0) continue;

    const gapEnd = end + minutes * 60000;
    if (now >= end && now < gapEnd) {
      return { kind: "gap", entryKey: entry.key, fraction: (now - end) / (gapEnd - end) };
    }
  }

  return { kind: "tail" };
}

function entryAnchor(entry: TimelineDisplayEntry) {
  const activeItem = entry.kind === "travel_leg" && entry.primary.status === "completed" && entry.secondary?.status !== "completed"
    ? entry.secondary ?? entry.primary
    : entry.primary;
  return timelineDisplayAnchor(activeItem);
}

function groupTimelineByDay(items: TimelineItem[]) {
  const groups: Array<{ key: string; label: string; entries: TimelineDisplayEntry[] }> = [];
  const openEntries: TimelineDisplayEntry[] = [];

  buildTimelineEntries(items).forEach((entry) => {
    const anchor = entryAnchor(entry);
    if (!anchor) {
      openEntries.push(entry);
      return;
    }
    const date = new Date(anchor);
    const key = dateKeyFormatter.format(date);
    let group = groups.find((entry) => entry.key === key);
    if (!group) {
      group = { key, label: dayHeadingFormatter.format(date), entries: [] };
      groups.push(group);
    }
    group.entries.push(entry);
  });

  if (openEntries.length) groups.push({ key: "flexible", label: "Flexible timing", entries: openEntries });
  return groups;
}

function timelinePrimaryPlace(item: TimelineItem) {
  if (item.origin_name && item.destination_name) return `${item.origin_name} → ${item.destination_name}`;
  return timelineLocation(item);
}

function missingDetails(item: TimelineItem) {
  const missing: string[] = [];
  const stayWindowMoment = item.type === "hotel" && ["check_in", "check_out"].includes(item.occurrence_kind);
  const exactTimeRequired = ["flight", "train", "bus", "event", "activity", "restaurant", "transport"].includes(item.type);
  if (!timelineAnchor(item) && !stayWindowMoment && exactTimeRequired) missing.push("time");
  if (item.location_category !== "non_location" && timelineLocation(item) === "Location not set") missing.push("place");
  if (["flight", "train", "bus", "hotel"].includes(item.type) && !item.primary_ticket_url && !item.primary_ticket_attachment && !item.reference_code) {
    missing.push("ticket/reference");
  }
  return missing;
}

function missingDetailsForEntry(entry: TimelineDisplayEntry) {
  return Array.from(new Set(entry.secondary
    ? [...missingDetails(entry.primary), ...missingDetails(entry.secondary)]
    : missingDetails(entry.primary)));
}

function travelDuration(departure: TimelineItem, arrival: TimelineItem | undefined) {
  if (!departure.start_at || !arrival?.start_at) return null;
  const minutes = Math.round((new Date(arrival.start_at).getTime() - new Date(departure.start_at).getTime()) / 60000);
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  if (!hours) return `${remaining}m in transit`;
  return `${hours}h${remaining ? ` ${remaining}m` : ""} in transit`;
}

function gapDurationLabel(minutes: number) {
  const total = Math.abs(minutes);
  const hours = Math.floor(total / 60);
  const remaining = total % 60;
  if (!hours) return `${remaining}m`;
  return remaining ? `${hours}h ${remaining}m` : `${hours}h`;
}

function timelineItemTitle(item: TimelineItem) {
  return item.title_override || (item.occurrence_kind === "legacy" ? item.title : item.display_title);
}

function usageCountForPlace(place: TripPlace, items: TimelineItem[]) {
  return items.filter((item) =>
    item.place === place.place.id ||
    item.origin_place === place.place.id ||
    item.destination_place === place.place.id,
  ).length;
}

function googleMapsPlaceHref(place: TripPlace) {
  const latitude = place.place.effective_latitude;
  const longitude = place.place.effective_longitude;
  const query = latitude && longitude
    ? `${latitude},${longitude}`
    : place.place.effective_address || place.label || place.place.name;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

function gapActionHref(tripId: string, item: TimelineItem) {
  const template = item.gap_after?.label === "free_time" ? "activity" : "transport";
  return `/trips/${tripId}/timeline/new?template=${template}`;
}

function categoryForGoogleTypes(types: readonly string[]): TripPlaceCategory {
  if (types.includes("airport")) return "airport";
  if (types.some((type) => ["train_station", "transit_station", "bus_station"].includes(type))) return "station";
  if (types.some((type) => ["lodging", "hotel"].includes(type))) return "hotel";
  if (types.some((type) => ["restaurant", "cafe", "bar"].includes(type))) return "restaurant";
  if (types.some((type) => ["stadium", "event_venue", "performing_arts_theater"].includes(type))) return "venue";
  if (types.some((type) => ["tourist_attraction", "museum", "amusement_park"].includes(type))) return "activity";
  if (types.some((type) => ["locality", "administrative_area_level_1", "country"].includes(type))) return "city";
  return "other";
}

function timelineWindowNoteForCard(item: TimelineItem) {
  return buildTimelineWindowNote(item);
}

function useDismissOnOutside(open: boolean, close: () => void) {
  const containerRef = useRef<HTMLDetailsElement | null>(null);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        close();
      }
    }

    function handleFocusIn(event: FocusEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        close();
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("focusin", handleFocusIn);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("focusin", handleFocusIn);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [close, open]);

  return containerRef;
}

function MissingDetailsIndicator({ missing }: { missing: string[] }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const containerRef = useDismissOnOutside(open, close);

  if (!missing.length) return null;
  return (
    <details className={styles.missingDetailsPopover} onToggle={(event) => setOpen(event.currentTarget.open)} open={open} ref={containerRef}>
      <summary onClick={(event) => {
        event.preventDefault();
        setOpen((current) => !current);
      }}>
        <AlertTriangle aria-hidden="true" size={13} />
        Needs {missing.length}
      </summary>
      <div>
        {missing.map((detail) => (
          <span key={detail}>Needs {detail}</span>
        ))}
      </div>
    </details>
  );
}

function NowMarker({ label }: { label: string }) {
  return (
    <div className={styles.timelineNow}>
      <span className={styles.timelineNowMeta}>
        <strong>Now</strong>
        <span>{label}</span>
      </span>
      <span aria-hidden="true" className={styles.timelineNowTick} />
    </div>
  );
}

function SavedPlaceMenu({ label, onDelete, onEdit }: { label: string; onDelete: () => void; onEdit: () => void }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const containerRef = useDismissOnOutside(open, close);

  return (
    <details className={styles.savedPlaceMenu} onToggle={(event) => setOpen(event.currentTarget.open)} open={open} ref={containerRef}>
      <summary aria-label={`Actions for ${label}`} onClick={(event) => {
        event.preventDefault();
        setOpen((current) => !current);
      }}>
        <MoreVertical aria-hidden="true" size={15} />
      </summary>
      <div>
        <button onClick={() => { close(); onEdit(); }} type="button">
          <Pencil aria-hidden="true" size={14} />
          Edit place
        </button>
        <button className={styles.savedPlaceMenuDelete} onClick={() => { close(); onDelete(); }} type="button">
          <Trash2 aria-hidden="true" size={14} />
          Delete place
        </button>
      </div>
    </details>
  );
}

export function TripPage({ tripId }: { tripId: string }) {
  const router = useRouter();
  const { authorizedRequest, isAuthenticated, ready } = useAuth();
  const [overview, setOverview] = useState<TripOverviewResponse | null>(null);
  const [mapData, setMapData] = useState<TripMapDataResponse | null>(null);
  const [destinationCandidates, setDestinationCandidates] = useState<DestinationCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [savingPlace, setSavingPlace] = useState(false);
  const [placeError, setPlaceError] = useState<string | null>(null);
  const [placeName, setPlaceName] = useState("");
  const [placeAddress, setPlaceAddress] = useState("");
  const [placeMapsUrl, setPlaceMapsUrl] = useState("");
  const [placeLatitude, setPlaceLatitude] = useState("");
  const [placeLongitude, setPlaceLongitude] = useState("");
  const [placeCategory, setPlaceCategory] = useState<TripPlaceCategory>("other");
  const [verifyingPlace, setVerifyingPlace] = useState(false);
  const [placeVerification, setPlaceVerification] = useState<MapsUrlVerification | null>(null);
  const [googlePlace, setGooglePlace] = useState<GooglePlaceSelection | null>(null);
  const [editingPlace, setEditingPlace] = useState<TripPlace | null>(null);
  const [editPlaceName, setEditPlaceName] = useState("");
  const [editPlaceAddress, setEditPlaceAddress] = useState("");
  const [editPlaceLocality, setEditPlaceLocality] = useState("");
  const [editPlaceCountryCode, setEditPlaceCountryCode] = useState("");
  const [editPlaceLatitude, setEditPlaceLatitude] = useState("");
  const [editPlaceLongitude, setEditPlaceLongitude] = useState("");
  const [editPlaceLabel, setEditPlaceLabel] = useState("");
  const [editPlaceNotes, setEditPlaceNotes] = useState("");
  const [editPlaceCategory, setEditPlaceCategory] = useState<TripPlaceCategory>("other");
  const [savingPlaceEdit, setSavingPlaceEdit] = useState(false);
  const [pendingPlaceDelete, setPendingPlaceDelete] = useState<TripPlace | null>(null);
  const [deletingPlace, setDeletingPlace] = useState(false);
  const [placeManagementError, setPlaceManagementError] = useState<string | null>(null);
  const [savingDestination, setSavingDestination] = useState(false);
  const [destinationError, setDestinationError] = useState<string | null>(null);
  const [destinationPlaceId, setDestinationPlaceId] = useState("");
  const [destinationLabel, setDestinationLabel] = useState("");
  const [destinationCountryCode, setDestinationCountryCode] = useState("");
  const [destinationMapsUrl, setDestinationMapsUrl] = useState("");
  const [destinationLatitude, setDestinationLatitude] = useState("");
  const [destinationLongitude, setDestinationLongitude] = useState("");
  const [destinationAdvancedOpen, setDestinationAdvancedOpen] = useState(false);
  const [destinationVerification, setDestinationVerification] = useState<MapsUrlVerification | null>(null);
  const [verifyingDestination, setVerifyingDestination] = useState(false);
  const [deletingDestinationId, setDeletingDestinationId] = useState<string | null>(null);
  const [pendingDestinationDelete, setPendingDestinationDelete] = useState<TripDestination | null>(null);
  const [destinationDialogOpen, setDestinationDialogOpen] = useState(false);
  const [destinationEntryMode, setDestinationEntryMode] = useState<DestinationEntryMode>("manual");
  const [destinationListExpanded, setDestinationListExpanded] = useState(false);
  const [destinationSearch, setDestinationSearch] = useState("");
  const [placeDialogOpen, setPlaceDialogOpen] = useState(false);
  const [placeEntryMode, setPlaceEntryMode] = useState<PlaceEntryMode>("manual");
  const [placeListExpanded, setPlaceListExpanded] = useState(false);
  const [placeSearch, setPlaceSearch] = useState("");
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const googleMapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const showLegacyTools = process.env.NEXT_PUBLIC_SHOW_LEGACY_TOOLS === "1";

  const loadTrip = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [overviewResponse, mapResponse, candidateResponse] = await Promise.all([
        authorizedRequest<TripOverviewResponse>(`/trips/${tripId}/overview/`),
        authorizedRequest<TripMapDataResponse>(`/trips/${tripId}/map-data/`),
        authorizedRequest<DestinationCandidate[]>(`/trips/${tripId}/destination-candidates/`),
      ]);
      setOverview(overviewResponse);
      setMapData(mapResponse);
      setDestinationCandidates(candidateResponse);
    } catch (loadError) {
      setError(formatRequestError(loadError, "Unable to load this trip."));
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest, tripId]);

  useEffect(() => {
    if (!ready || !isAuthenticated) return;
    void loadTrip();
  }, [isAuthenticated, loadTrip, ready, reloadKey]);

  const mapPlaces = useMemo(() => mapData ? tripMapDataToPlaces(mapData) : [], [mapData]);
  const locatedTripPlaces = useMemo(
    () => mapData?.places.filter((tripPlace) =>
      tripPlace.place.effective_latitude !== null && tripPlace.place.effective_longitude !== null,
    ) ?? [],
    [mapData],
  );
  const availableDestinationPlaces = useMemo(() => {
    const destinationPlaceIds = new Set(
      mapData?.destinations.map((destination) => destination.place?.id).filter(Boolean),
    );
    return locatedTripPlaces.filter((tripPlace) => !destinationPlaceIds.has(tripPlace.place.id));
  }, [locatedTripPlaces, mapData]);
  const otherAvailableDestinationPlaces = useMemo(() => {
    const suggestedIds = new Set(destinationCandidates.map((candidate) => candidate.place_id));
    return availableDestinationPlaces.filter((tripPlace) => !suggestedIds.has(tripPlace.place.id));
  }, [availableDestinationPlaces, destinationCandidates]);
  const visibleDestinations = useMemo(() => {
    const destinations = mapData?.destinations ?? [];
    if (!destinationListExpanded) return destinations.slice(0, compactListLimit);
    const query = destinationSearch.trim().toLocaleLowerCase();
    if (!query) return destinations;
    return destinations.filter((destination) => [
      destination.label,
      destination.country_code,
      destination.place?.effective_locality_name,
    ].filter(Boolean).join(" ").toLocaleLowerCase().includes(query));
  }, [destinationListExpanded, destinationSearch, mapData]);
  const visiblePlaces = useMemo(() => {
    const places = mapData?.places ?? [];
    if (!placeListExpanded) return places.slice(0, compactListLimit);
    const query = placeSearch.trim().toLocaleLowerCase();
    if (!query) return places;
    return places.filter((tripPlace) => [
      tripPlace.label,
      tripPlace.place.name,
      tripPlace.place.effective_address,
      tripPlace.place.effective_locality_name,
      tripPlace.category,
    ].filter(Boolean).join(" ").toLocaleLowerCase().includes(query));
  }, [mapData, placeListExpanded, placeSearch]);
  const trip = overview?.trip ?? null;
  const canEdit = trip ? trip.access_role !== "reader" : false;
  const timelineGroups = useMemo(() => groupTimelineByDay(overview?.items ?? []), [overview?.items]);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(interval);
  }, []);

  const nowPlacement = useMemo(
    () => resolveNowPlacement(buildTimelineEntries(overview?.items ?? []), now),
    [overview?.items, now],
  );
  const nowLabel = useMemo(
    () => new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(now)),
    [now],
  );
  const missingDetailCount = useMemo(
    () => (overview?.items ?? []).reduce((sum, item) => sum + missingDetails(item).length, 0),
    [overview?.items],
  );
  const ticketReadyCount = useMemo(
    () => (overview?.items ?? []).filter((item) => item.primary_ticket_url || item.primary_ticket_attachment || item.reference_code).length,
    [overview?.items],
  );
  const freeTimeCount = useMemo(
    () => (overview?.items ?? []).filter((item) => item.gap_after?.label === "free_time").length,
    [overview?.items],
  );
  const tightGapCount = overview?.summary.tight_gap_warnings.length ?? 0;
  const nextItem = overview?.summary.next_upcoming_item ?? null;

  useEffect(() => {
    if (!destinationDialogOpen && !placeDialogOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = window.requestAnimationFrame(() => {
      const dialog = document.querySelector<HTMLElement>("[data-entry-dialog='open']");
      dialog?.querySelector<HTMLElement>("button[role='radio'], input, select")?.focus();
    });
    function handleKeyDown(event: KeyboardEvent) {
      const dialog = document.querySelector<HTMLElement>("[data-entry-dialog='open']");
      if (!dialog) return;
      if (event.key === "Escape") {
        event.preventDefault();
        if (destinationDialogOpen) closeDestinationDialog();
        if (placeDialogOpen) closePlaceDialog();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
        "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])",
      )).filter((element) => !element.hasAttribute("hidden"));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [destinationDialogOpen, placeDialogOpen]);

  function resetDestinationDraft() {
    setDestinationPlaceId("");
    setDestinationLabel("");
    setDestinationCountryCode("");
    setDestinationMapsUrl("");
    setDestinationLatitude("");
    setDestinationLongitude("");
    setDestinationAdvancedOpen(false);
    setDestinationVerification(null);
    setDestinationError(null);
  }

  function changeDestinationMode(mode: DestinationEntryMode) {
    resetDestinationDraft();
    setDestinationEntryMode(mode);
  }

  function openDestinationDialog() {
    resetDestinationDraft();
    setDestinationEntryMode(
      availableDestinationPlaces.length ? "saved" : googleMapsApiKey ? "google" : "url",
    );
    setDestinationDialogOpen(true);
  }

  function closeDestinationDialog() {
    if (savingDestination) return;
    setDestinationDialogOpen(false);
    window.requestAnimationFrame(() => document.getElementById("add-destination-button")?.focus());
  }

  function resetPlaceDraft() {
    setPlaceName("");
    setPlaceAddress("");
    setPlaceMapsUrl("");
    setPlaceLatitude("");
    setPlaceLongitude("");
    setPlaceCategory("other");
    setPlaceVerification(null);
    setGooglePlace(null);
    setPlaceError(null);
  }

  function changePlaceMode(mode: PlaceEntryMode) {
    resetPlaceDraft();
    setPlaceEntryMode(mode);
  }

  function openPlaceDialog() {
    resetPlaceDraft();
    setPlaceEntryMode(googleMapsApiKey ? "google" : "url");
    setPlaceDialogOpen(true);
  }

  function closePlaceDialog() {
    if (savingPlace) return;
    setPlaceDialogOpen(false);
    window.requestAnimationFrame(() => document.getElementById("add-place-button")?.focus());
  }

  async function addPlace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingPlace(true);
    setPlaceError(null);
    try {
      const coordinates = normalizeCoordinatePair(placeLatitude, placeLongitude);
      const placeInput: Record<string, string | string[]> = googlePlace ? {
        name: placeName,
        provider: "google",
        provider_place_id: googlePlace.id,
        provider_formatted_address: googlePlace.address,
        provider_locality_name: googlePlace.locality,
        provider_country_code: googlePlace.countryCode.toUpperCase(),
        provider_latitude: coordinates?.latitude ?? normalizeCoordinate(googlePlace.latitude, "latitude"),
        provider_longitude: coordinates?.longitude ?? normalizeCoordinate(googlePlace.longitude, "longitude"),
        provider_types: googlePlace.types,
      } : { name: placeName, provider: "custom" };
      if (!googlePlace && placeAddress) placeInput.address = placeAddress;
      if (!googlePlace && coordinates) {
        placeInput.latitude = coordinates.latitude;
        placeInput.longitude = coordinates.longitude;
      }
      await authorizedRequest(`/trips/${tripId}/places/`, {
        method: "POST",
        body: JSON.stringify({
          category: placeCategory,
          place_input: placeInput,
          sequence: mapData?.places.length ?? 0,
        }),
      });
      const refreshed = await authorizedRequest<TripMapDataResponse>(`/trips/${tripId}/map-data/`);
      setMapData(refreshed);
      resetPlaceDraft();
      setPlaceDialogOpen(false);
      window.requestAnimationFrame(() => document.getElementById("add-place-button")?.focus());
    } catch (saveError) {
      setPlaceError(formatRequestError(saveError, "Unable to save this place."));
    } finally {
      setSavingPlace(false);
    }
  }

  function openPlaceEdit(tripPlace: TripPlace) {
    setEditingPlace(tripPlace);
    setEditPlaceName(tripPlace.place.name);
    setEditPlaceAddress(tripPlace.place.effective_address ?? "");
    setEditPlaceLocality(tripPlace.place.effective_locality_name ?? "");
    setEditPlaceCountryCode(tripPlace.place.effective_country_code);
    setEditPlaceLatitude(tripPlace.place.effective_latitude ?? "");
    setEditPlaceLongitude(tripPlace.place.effective_longitude ?? "");
    setEditPlaceLabel(tripPlace.label);
    setEditPlaceNotes(tripPlace.notes ?? "");
    setEditPlaceCategory(tripPlace.category);
    setPlaceManagementError(null);
  }

  async function savePlaceEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingPlace) return;
    setSavingPlaceEdit(true);
    setPlaceManagementError(null);
    try {
      const coordinates = normalizeCoordinatePair(editPlaceLatitude, editPlaceLongitude);
      const updated = await authorizedRequest<TripPlace>(`/trips/${tripId}/places/${editingPlace.id}/`, {
        method: "PATCH",
        body: JSON.stringify({
          label: editPlaceLabel.trim(),
          notes: editPlaceNotes.trim() || null,
          category: editPlaceCategory,
          place_updates: {
            name: editPlaceName.trim(),
            address: editPlaceAddress.trim() || null,
            locality_name: editPlaceLocality.trim() || null,
            country_code: editPlaceCountryCode.trim().toUpperCase(),
            latitude: coordinates?.latitude ?? null,
            longitude: coordinates?.longitude ?? null,
          },
        }),
      });
      setMapData((current) => current ? {
        ...current,
        places: current.places.map((tripPlace) => tripPlace.id === updated.id ? updated : tripPlace),
      } : current);
      setEditingPlace(null);
    } catch (saveError) {
      setPlaceManagementError(formatRequestError(saveError, "Unable to update this saved place."));
    } finally {
      setSavingPlaceEdit(false);
    }
  }

  async function deleteSavedPlace() {
    if (!pendingPlaceDelete) return;
    setDeletingPlace(true);
    setPlaceManagementError(null);
    try {
      await authorizedRequest(`/trips/${tripId}/places/${pendingPlaceDelete.id}/`, { method: "DELETE" });
      setMapData((current) => current ? {
        ...current,
        places: current.places.filter((tripPlace) => tripPlace.id !== pendingPlaceDelete.id),
      } : current);
      setDestinationCandidates((current) => current.filter((candidate) => candidate.place_id !== pendingPlaceDelete.place.id));
      if (destinationPlaceId === pendingPlaceDelete.place.id) setDestinationPlaceId("");
      setPendingPlaceDelete(null);
    } catch (deleteError) {
      setPlaceManagementError(formatRequestError(deleteError, "Unable to delete this saved place."));
    } finally {
      setDeletingPlace(false);
    }
  }

  const selectGooglePlace = useCallback((selection: GooglePlaceSelection) => {
    setGooglePlace(selection);
    setPlaceName(selection.name);
    setPlaceAddress(selection.address);
    setPlaceLatitude(normalizeCoordinate(selection.latitude, "latitude"));
    setPlaceLongitude(normalizeCoordinate(selection.longitude, "longitude"));
    setPlaceCategory(categoryForGoogleTypes(selection.types));
    setPlaceVerification(null);
    setPlaceError(null);
  }, []);

  const selectGoogleDestination = useCallback((selection: GooglePlaceSelection) => {
    setDestinationPlaceId("");
    setDestinationLabel(selection.locality || selection.name);
    setDestinationCountryCode(selection.countryCode.toUpperCase());
    setDestinationLatitude(normalizeCoordinate(selection.latitude, "latitude"));
    setDestinationLongitude(normalizeCoordinate(selection.longitude, "longitude"));
    setDestinationVerification(null);
    setDestinationError(null);
  }, []);

  async function verifyPlaceMapsUrl() {
    setVerifyingPlace(true);
    setPlaceError(null);
    try {
      const result = await authorizedRequest<MapsUrlVerification>(`/trips/${tripId}/places/verify-url/`, {
        method: "POST",
        body: JSON.stringify({ maps_url: placeMapsUrl }),
      });
      setPlaceVerification(result);
      if (result.name && !placeName) setPlaceName(result.name);
      if (result.address && !placeAddress) setPlaceAddress(result.address);
      if (result.latitude && !placeLatitude) setPlaceLatitude(result.latitude);
      if (result.longitude && !placeLongitude) setPlaceLongitude(result.longitude);
    } catch (verifyError) {
      setPlaceVerification(null);
      setPlaceError(formatRequestError(verifyError, "Unable to verify this Maps URL."));
    } finally {
      setVerifyingPlace(false);
    }
  }

  async function confirmDestination(candidate: DestinationCandidate) {
    setSavingDestination(true);
    setDestinationError(null);
    try {
      await authorizedRequest(`/trips/${tripId}/destinations/`, {
        method: "POST",
        body: JSON.stringify({
          place_id: candidate.place_id,
          label: candidate.label,
          country_code: candidate.country_code,
          sequence: mapData?.destinations.length ?? 0,
          source: "place",
        }),
      });
      await loadTrip();
      resetDestinationDraft();
      setDestinationDialogOpen(false);
      window.requestAnimationFrame(() => document.getElementById("add-destination-button")?.focus());
    } catch (saveError) {
      setDestinationError(formatRequestError(saveError, "Unable to add this globe destination."));
    } finally {
      setSavingDestination(false);
    }
  }

  function selectDestinationPlace(placeId: string) {
    setDestinationPlaceId(placeId);
    setDestinationVerification(null);
    setDestinationMapsUrl("");
    if (!placeId) return;
    const tripPlace = locatedTripPlaces.find((entry) => entry.place.id === placeId);
    if (!tripPlace) return;
    setDestinationLabel(tripPlace.place.effective_locality_name || tripPlace.label || tripPlace.place.name);
    setDestinationCountryCode(tripPlace.place.effective_country_code || "");
    setDestinationLatitude("");
    setDestinationLongitude("");
  }

  async function verifyDestinationMapsUrl() {
    setVerifyingDestination(true);
    setDestinationError(null);
    try {
      const result = await authorizedRequest<MapsUrlVerification>(`/trips/${tripId}/places/verify-url/`, {
        method: "POST",
        body: JSON.stringify({ maps_url: destinationMapsUrl }),
      });
      setDestinationVerification(result);
      if (result.name && !destinationLabel) setDestinationLabel(result.name);
      if (result.latitude) setDestinationLatitude(result.latitude);
      if (result.longitude) setDestinationLongitude(result.longitude);
      setDestinationPlaceId("");
    } catch (verifyError) {
      setDestinationVerification(null);
      setDestinationError(formatRequestError(verifyError, "Unable to verify this Maps URL."));
    } finally {
      setVerifyingDestination(false);
    }
  }

  async function addDestination(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingDestination(true);
    setDestinationError(null);
    try {
      const body: Record<string, string | number> = {
        label: destinationLabel.trim(),
        country_code: destinationCountryCode.trim().toUpperCase(),
        sequence: mapData?.destinations.length ?? 0,
      };
      if (destinationPlaceId) {
        body.place_id = destinationPlaceId;
        body.source = "place";
      } else {
        const coordinates = normalizeCoordinatePair(destinationLatitude, destinationLongitude);
        if (!coordinates) throw new Error("Enter both latitude and longitude.");
        body.latitude = coordinates.latitude;
        body.longitude = coordinates.longitude;
        body.source = "manual";
      }
      await authorizedRequest<TripDestination>(`/trips/${tripId}/destinations/`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      await loadTrip();
      resetDestinationDraft();
      setDestinationDialogOpen(false);
      window.requestAnimationFrame(() => document.getElementById("add-destination-button")?.focus());
    } catch (saveError) {
      setDestinationError(formatRequestError(saveError, "Unable to add this globe destination."));
    } finally {
      setSavingDestination(false);
    }
  }

  async function deleteDestination() {
    if (!pendingDestinationDelete) return;
    setDeletingDestinationId(pendingDestinationDelete.id);
    setDestinationError(null);
    try {
      await authorizedRequest(`/trips/${tripId}/destinations/${pendingDestinationDelete.id}/`, {
        method: "DELETE",
      });
      await loadTrip();
      setPendingDestinationDelete(null);
    } catch (deleteError) {
      setDestinationError(formatRequestError(deleteError, "Unable to remove this globe destination."));
    } finally {
      setDeletingDestinationId(null);
    }
  }

  async function downloadCalendar() {
    setCalendarLoading(true);
    setCalendarError(null);
    try {
      const response = await fetch(`/api/proxy/trips/${tripId}/calendar/`);
      if (!response.ok) throw new Error("Unable to export this trip calendar.");
      const url = window.URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `${trip?.title || "trippy-trip"}.ics`;
      link.click();
      window.URL.revokeObjectURL(url);
    } catch (downloadError) {
      setCalendarError(formatRequestError(downloadError, "Unable to export this trip calendar."));
    } finally {
      setCalendarLoading(false);
    }
  }

  return (
    <AuthGuard>
      <Shell currentTrip={trip}>
        {trip ? (
          <section className={styles.tripReferenceHeader}>
            <div className={styles.tripReferenceCopy}>
              <LinkButton href="/trips" icon={ArrowLeft} variant="tertiary">Back to trips</LinkButton>
              <span className={styles.eyebrow}>{tripDateRange(trip)}</span>
              <div className={styles.tripReferenceTitle}>
                <h1>{trip.title}</h1>
                <Badge tone={tripStatus(trip) === "Current" ? "info" : "neutral"}>{tripStatus(trip)}</Badge>
              </div>
              <p>{trip.description || mapData?.destinations.map((item) => item.label).join(" · ") || trip.main_location || "Destinations can be added when plans become firm."}</p>
              <div className={styles.tripReferenceActions}>
                {canEdit ? <LinkButton href={`/trips/${trip.id}/timeline/new`} icon={Plus}>Add item</LinkButton> : null}
                <Button disabled={calendarLoading} icon={Download} onClick={() => void downloadCalendar()} variant="secondary">
                  {calendarLoading ? "Exporting" : "Calendar"}
                </Button>
                <LinkButton href={`/trips/${trip.id}/print`} icon={Printer} variant="secondary">Print</LinkButton>
                {trip.is_owner ? <LinkButton href={`/trips/${trip.id}/sharing`} icon={Share2} variant="secondary">Share</LinkButton> : null}
                <LinkButton href={`/trips/${trip.id}/memories`} icon={Map} variant="secondary">Memories</LinkButton>
                {canEdit ? <LinkButton href={`/trips/${trip.id}/edit`} icon={Pencil} variant="secondary">Edit trip</LinkButton> : null}
              </div>
              {calendarError ? <span className={styles.formError}>{calendarError}</span> : null}

              {overview && mapData ? (
                <>
                </>
              ) : null}
            </div>
            <div className={styles.tripReferenceMap} id="trip-map">
              {loading ? <div className={styles.tripMapState}>Loading trip map</div> : mapPlaces.length ? (
                <GoogleTripMap compact onBack={() => router.push("/globe")} places={mapPlaces} tripId={tripId} />
              ) : (
                <div className={styles.tripMapState}><MapPin aria-hidden="true" size={22} /><strong>No located places yet</strong><span>Confirmed places will appear here.</span></div>
              )}
            </div>
          </section>
        ) : null}

        {loading ? <RequestSurface noun="trip" state="loading" /> : null}
        {!loading && error ? (
          <RequestSurface error={error} noun="trip" onRetry={() => setReloadKey((value) => value + 1)} state="error" />
        ) : null}

        {!loading && !error && overview && mapData ? (
          <>
            <section className={styles.tripWorkspace}>
              <div className={styles.tripMain}>
                <section className={styles.tripGuideStrip} aria-label="Trip guide status">
                  <article>
                    <span><CalendarDays aria-hidden="true" size={17} />Next</span>
                    <strong>{nextItem?.title || "No upcoming item"}</strong>
                    <small>{nextItem ? guideSummaryTime(nextItem) : "Add dated items to build the guide."}</small>
                  </article>
                  <article className={tightGapCount ? styles.guideWarning : ""}>
                    <span><AlertTriangle aria-hidden="true" size={17} />Movement</span>
                    <strong>{tightGapCount ? `${tightGapCount} tight gap${tightGapCount === 1 ? "" : "s"}` : `${freeTimeCount} free window${freeTimeCount === 1 ? "" : "s"}`}</strong>
                    <small>{tightGapCount ? overview.summary.tight_gap_warnings[0]?.text : "Free time is shown between scheduled items."}</small>
                  </article>
                  <article className={missingDetailCount ? styles.guideWarning : ""}>
                    <span><ListChecks aria-hidden="true" size={17} />Completeness</span>
                    <strong>{missingDetailCount ? `${missingDetailCount} missing detail${missingDetailCount === 1 ? "" : "s"}` : "Guide ready"}</strong>
                    <small>{ticketReadyCount} item{ticketReadyCount === 1 ? "" : "s"} with ticket or reference access.</small>
                  </article>
                </section>

                <div className={styles.realTimeline}>
                  <div className={styles.sectionHeading}>
                    <div><span className={styles.eyebrow}>Planner</span><h2>Timeline guide</h2></div>
                    <Badge tone="info">{overview.items.length} items</Badge>
                  </div>
                  {overview.items.length ? (
                    <div className={styles.realTimelineItems}>
                      {nowPlacement?.kind === "before" ? <NowMarker label={nowLabel} /> : null}
                      {timelineGroups.map((group) => (
                        <section className={styles.timelineDayGroup} key={group.key}>
                          <div className={styles.timelineDayHeading}>
                            <CalendarDays aria-hidden="true" size={15} />
                            <strong>{group.label}</strong>
                          </div>
                          {group.entries.map((entry) => {
                            const item = entry.kind === "travel_leg" && entry.primary.status === "completed" && entry.secondary?.status !== "completed"
                              ? entry.secondary ?? entry.primary
                              : entry.primary;
                            const actionRows = entry.kind === "travel_leg" ? [] : buildTimelineActionRows(item);
                            const primaryAction = buildPrimaryTimelineAction(item);
                            const missing = missingDetailsForEntry(entry);
                            const windowNote = entry.kind === "travel_leg" ? null : timelineWindowNoteForCard(item);
                            const gap = entry.gapSource.gap_after;
                            const duration = entry.kind === "travel_leg" ? travelDuration(entry.primary, entry.secondary) : null;
                            return (
                              <div className={styles.realTimelineEntry} key={entry.key}>
                                <article className={styles.realTimelineRow}>
                                  <time>
                                    <strong>{primaryAction?.value || timelineTime(item)}</strong>
                                    <span>{primaryAction?.label || timelineDate(item)}</span>
                                  </time>
                                  <span className={styles.dayDot} />
                                  <div className={`${styles.realTimelineCard} ${entry.kind === "travel_leg" ? styles.travelLegTimelineCard : ""}`}>
                                    <TravelIcon type={item.type} />
                                    <div className={styles.realTimelineCopy}>
                                      <strong>{entry.kind === "travel_leg" ? timelineItemTitle(entry.primary) : timelineItemTitle(item)}</strong>
                                      <span>{entry.kind === "travel_leg" ? timelinePrimaryPlace(entry.primary) : timelinePrimaryPlace(item)}</span>
                                      {entry.kind === "travel_leg" ? (
                                        <div className={styles.travelLegMilestones}>
                                          <span data-complete={entry.primary.status === "completed" || undefined}>
                                            <strong>Depart</strong>
                                            <small>{entry.primary.start_at ? guideTimeFormatter.format(new Date(entry.primary.start_at)) : "Time open"} · {timelineLocation(entry.primary)}</small>
                                          </span>
                                          <span data-complete={entry.secondary?.status === "completed" || undefined}>
                                            <strong>Arrive</strong>
                                            <small>{entry.secondary?.start_at ? guideTimeFormatter.format(new Date(entry.secondary.start_at)) : "Time open"} · {entry.secondary ? timelineLocation(entry.secondary) : "Arrival not set"}</small>
                                          </span>
                                          {duration ? <em>{duration}</em> : null}
                                        </div>
                                      ) : (
                                        <div className={styles.timelineActionRows}>
                                          {actionRows.slice(1).map((row) => (
                                            <span className={styles[`timelineAction${row.tone === "warning" ? "Warning" : row.tone === "accent" ? "Accent" : "Neutral"}`]} key={`${row.label}-${row.timestamp}`}>
                                              {row.label}: <strong>{row.value}</strong>
                                            </span>
                                          ))}
                                        </div>
                                      )}
                                      {item.placement_note ? <small>{item.placement_note}</small> : null}
                                      {windowNote ? <small>{windowNote}</small> : null}
                                      <MissingDetailsIndicator missing={missing} />
                                    </div>
                                    <div className={styles.realTimelineActions}>
                                      <LinkButton compact href={`/trips/${tripId}/timeline/${item.id}`} icon={ArrowRight} title="Details" variant="tertiary">Details</LinkButton>
                                      {item.primary_ticket_url ? (
                                        <LinkButton href={item.primary_ticket_url} icon={Ticket} rel="noreferrer" target="_blank" variant="secondary">Ticket</LinkButton>
                                      ) : item.primary_ticket_attachment ? (
                                        <LinkButton href={`/api/proxy/attachments/${item.primary_ticket_attachment.id}/download/`} icon={Ticket} target="_blank" variant="secondary">Ticket</LinkButton>
                                      ) : null}
                                      {item.maps_url ? (
                                        <LinkButton href={item.maps_url} icon={MapPin} rel="noreferrer" target="_blank" variant="secondary">Map</LinkButton>
                                      ) : null}
                                    </div>
                                  </div>
                                </article>
                                {nowPlacement?.kind === "after" && nowPlacement.entryKey === entry.key ? (
                                  <NowMarker label={nowLabel} />
                                ) : null}
                                {gap ? (
                                  <div
                                    className={`${styles.timelineGap} ${gap.label === "tight" ? styles.timelineGapTight : gap.label === "overlap" ? styles.timelineGapOverlap : ""} ${nowPlacement?.kind === "gap" && nowPlacement.entryKey === entry.key ? styles.timelineGapNow : ""}`}
                                    style={{ "--gap-minutes": Math.max(0, gap.minutes) } as CSSProperties}
                                  >
                                    <span aria-hidden="true" className={styles.timelineGapRule} />
                                    {nowPlacement?.kind === "gap" && nowPlacement.entryKey === entry.key ? (
                                      <div
                                        className={styles.timelineNowInGap}
                                        style={{ "--now-fraction": nowPlacement.fraction } as CSSProperties}
                                      >
                                        <NowMarker label={nowLabel} />
                                      </div>
                                    ) : null}
                                    <span className={styles.timelineGapDuration}>{gapDurationLabel(gap.minutes)}</span>
                                    <span className={styles.timelineGapNote}>
                                      {gap.label === "free_time" ? (
                                        "Free before the next item"
                                      ) : gap.label === "tight" ? (
                                        <><b>Tight.</b> Little room to connect.</>
                                      ) : (
                                        <><b>Overlaps</b> the next item.</>
                                      )}
                                    </span>
                                    {canEdit ? (
                                      <LinkButton
                                        compact
                                        href={gapActionHref(tripId, entry.gapSource)}
                                        icon={gap.label === "free_time" ? Plus : Route}
                                        title={gap.label === "free_time" ? "Add activity" : "Plan transfer"}
                                        variant="tertiary"
                                      >
                                        {gap.label === "free_time" ? "Add activity" : "Plan transfer"}
                                      </LinkButton>
                                    ) : null}
                                  </div>
                                ) : null}
                              </div>
                            );
                          })}
                        </section>
                      ))}
                      {nowPlacement?.kind === "tail" ? <NowMarker label={nowLabel} /> : null}
                    </div>
                  ) : <RequestSurface noun="timeline items" state="empty" />}
                </div>

              </div>

              <aside className={styles.tripAside}>
                <section className={styles.globeDestinationsPanel}>
                  <div className={styles.sectionHeading}>
                    <div><span className={styles.eyebrow}>Route</span><h2>Destinations</h2><p>Cities or regions that define the trip and appear on the globe.</p></div>
                    <div className={styles.compactPanelActions}>
                      <Badge>{mapData.destinations.length}</Badge>
                      {canEdit ? <Button id="add-destination-button" icon={Plus} onClick={openDestinationDialog}>Add</Button> : null}
                    </div>
                  </div>
                  {destinationListExpanded ? (
                    <label className={styles.compactListSearch}>
                      <Search aria-hidden="true" size={15} />
                      <span className={styles.srOnly}>Search destinations</span>
                      <input onChange={(event) => setDestinationSearch(event.target.value)} placeholder="Search destinations" type="search" value={destinationSearch} />
                    </label>
                  ) : null}
                  <div className={styles.globeDestinationList}>
                    {visibleDestinations.map((destination) => (
                      <article key={destination.id}>
                        <span className={styles.destinationSequence}>{mapData.destinations.findIndex((entry) => entry.id === destination.id) + 1}</span>
                        <div>
                          <strong>{destination.label}</strong>
                          <span>{destination.country_code || destination.place?.effective_locality_name || "General destination"}</span>
                        </div>
                        {canEdit ? (
                          <button
                            aria-label={`Remove ${destination.label}`}
                            className={styles.compactDeleteButton}
                            onClick={() => setPendingDestinationDelete(destination)}
                            type="button"
                          ><Trash2 aria-hidden="true" size={14} /></button>
                        ) : null}
                      </article>
                    ))}
                    {!mapData.destinations.length ? <p className={styles.mutedCopy}>Confirm the main city or region for this trip. Exact places can still be saved through timeline items.</p> : null}
                    {mapData.destinations.length && !visibleDestinations.length ? <p className={styles.mutedCopy}>No destinations match your search.</p> : null}
                  </div>
                  {mapData.destinations.length > compactListLimit ? (
                    <button className={styles.compactListToggle} onClick={() => {
                      setDestinationListExpanded((current) => !current);
                      setDestinationSearch("");
                    }} type="button">{destinationListExpanded ? "Show less" : `View all ${mapData.destinations.length}`}</button>
                  ) : null}
                </section>

                <section className={styles.savedPlacesPanel}>
                  <div className={styles.sectionHeading}>
                    <div><span className={styles.eyebrow}>Exact points</span><h2>Place library</h2><p>Reusable airports, hotels, stations, restaurants, and venues assigned by timeline items.</p></div>
                    <div className={styles.compactPanelActions}>
                      <Badge>{mapData.places.length}</Badge>
                      {canEdit ? <Button id="add-place-button" icon={Plus} onClick={openPlaceDialog}>Add</Button> : null}
                    </div>
                  </div>
                  {placeListExpanded ? (
                    <label className={styles.compactListSearch}>
                      <Search aria-hidden="true" size={15} />
                      <span className={styles.srOnly}>Search saved places</span>
                      <input onChange={(event) => setPlaceSearch(event.target.value)} placeholder="Search saved places" type="search" value={placeSearch} />
                    </label>
                  ) : null}
                  <div className={styles.savedPlaceList}>
                    {visiblePlaces.map((tripPlace) => {
                      const uses = usageCountForPlace(tripPlace, overview.items);
                      return (
                      <article key={tripPlace.id}>
                        <PlaceIcon category={tripPlace.category} />
                        <div className={styles.savedPlaceBody}>
                          <strong>{tripPlace.label || tripPlace.place.name}</strong>
                          <span>{tripPlace.place.effective_address || tripPlace.place.effective_locality_name || "Address not set"}</span>
                          <small>
                            <span className={styles.savedPlaceCategoryChip}>{tripPlace.category}</span>
                            <span className={styles.savedPlaceUsage}>{uses ? `Used by ${uses} timeline item${uses === 1 ? "" : "s"}` : "Available for future items"}</span>
                          </small>
                        </div>
                        <div className={styles.savedPlaceActions}>
                          <a aria-label={`Open ${tripPlace.label || tripPlace.place.name} in Google Maps`} href={googleMapsPlaceHref(tripPlace)} rel="noreferrer" target="_blank">
                            <ExternalLink aria-hidden="true" size={14} />
                          </a>
                          {canEdit ? (
                            <SavedPlaceMenu
                              label={tripPlace.label || tripPlace.place.name}
                              onDelete={() => {
                                setPendingPlaceDelete(tripPlace);
                                setPlaceManagementError(null);
                              }}
                              onEdit={() => openPlaceEdit(tripPlace)}
                            />
                          ) : null}
                        </div>
                      </article>
                      );
                    })}
                    {!mapData.places.length ? <p className={styles.mutedCopy}>No exact places are saved yet. Add one while creating a timeline item, or save an unassigned place below.</p> : null}
                    {mapData.places.length && !visiblePlaces.length ? <p className={styles.mutedCopy}>No saved places match your search.</p> : null}
                  </div>
                  {mapData.places.length > compactListLimit ? (
                    <button className={styles.compactListToggle} onClick={() => {
                      setPlaceListExpanded((current) => !current);
                      setPlaceSearch("");
                    }} type="button">{placeListExpanded ? "Show less" : `View all ${mapData.places.length}`}</button>
                  ) : null}
                </section>

                {showLegacyTools ? (
                  <div className={styles.fallbackPanel}>
                    <div><span className={styles.eyebrow}>Rollback</span><h3>Legacy trip tools</h3></div>
                    <LinkButton href={`/trips/${tripId}`} icon={ExternalLink} variant="tertiary">Open legacy trip tools</LinkButton>
                  </div>
                ) : null}
              </aside>
            </section>

            {destinationDialogOpen ? (
              <div
                className={`${styles.v2ModalOverlay} ${styles.entryDialogOverlay}`}
                onMouseDown={(event) => { if (event.target === event.currentTarget) closeDestinationDialog(); }}
              >
                <form
                  aria-label="Add destination"
                  aria-modal="true"
                  className={`${styles.v2Modal} ${styles.entryDialog} ${styles.integrationForm}`}
                  data-entry-dialog="open"
                  onSubmit={addDestination}
                  role="dialog"
                >
                  <div className={styles.entryDialogHeader}>
                    <div><span className={styles.eyebrow}>Globe route</span><h2>Add destination</h2><p>Choose a broad city or region for this trip.</p></div>
                    <button aria-label="Close add destination" className={styles.dialogCloseButton} onClick={closeDestinationDialog} type="button"><X aria-hidden="true" size={18} /></button>
                  </div>
                  <EntryModeSwitch
                    label="Destination source"
                    modes={[
                      { value: "saved", label: "Saved place" },
                      ...(googleMapsApiKey ? [{ value: "google" as const, label: "Google" }] : []),
                      { value: "url", label: "Maps URL" },
                      { value: "manual", label: "Manual" },
                    ]}
                    onChange={changeDestinationMode}
                    value={destinationEntryMode}
                  />

                  <div className={styles.entryDialogBody}>
                    {destinationEntryMode === "saved" ? (
                      <div className={styles.savedDestinationPicker}>
                        {destinationCandidates.length ? (
                          <div className={styles.destinationCandidateList} aria-label="Suggested trip destinations">
                            <span className={styles.eyebrow}>Suggested from your timeline</span>
                            {destinationCandidates.map((candidate) => (
                              <div key={`${candidate.label}-${candidate.country_code}`}>
                                <span><strong>{candidate.label}</strong><small>{candidate.source_place_name}</small></span>
                                <Button disabled={savingDestination} icon={Plus} onClick={() => void confirmDestination(candidate)} type="button" variant="secondary">Add</Button>
                              </div>
                            ))}
                          </div>
                        ) : null}
                        {otherAvailableDestinationPlaces.length ? (
                          <label>
                            <span>{destinationCandidates.length ? "Other saved places" : "Saved place"}</span>
                            <select onChange={(event) => selectDestinationPlace(event.target.value)} value={destinationPlaceId}>
                              <option value="">Choose a located place</option>
                              {otherAvailableDestinationPlaces.map((tripPlace) => (
                                  <option key={tripPlace.id} value={tripPlace.place.id}>
                                    {tripPlace.place.effective_locality_name || tripPlace.label || tripPlace.place.name}
                                  </option>
                              ))}
                            </select>
                          </label>
                        ) : null}
                        {!otherAvailableDestinationPlaces.length && !destinationCandidates.length ? <p className={styles.mutedCopy}>No located saved places are available. Choose Google, Maps URL, or Manual instead.</p> : null}
                      </div>
                    ) : null}

                    {destinationEntryMode === "google" && googleMapsApiKey ? (
                      <div className={styles.googlePlaceField}>
                        <span>Search Google Places</span>
                        <GooglePlaceAutocomplete apiKey={googleMapsApiKey} onSelect={selectGoogleDestination} />
                      </div>
                    ) : null}

                    {destinationEntryMode === "url" ? (
                      <label>
                        <span>Maps URL</span>
                        <div className={styles.mapUrlField}>
                          <input onChange={(event) => {
                            setDestinationMapsUrl(event.target.value);
                            setDestinationVerification(null);
                            setDestinationLabel("");
                            setDestinationCountryCode("");
                            setDestinationLatitude("");
                            setDestinationLongitude("");
                          }} placeholder="https://maps.google.com/..." type="url" value={destinationMapsUrl} />
                          <Button disabled={!destinationMapsUrl || verifyingDestination} icon={ScanSearch} onClick={verifyDestinationMapsUrl} type="button" variant="secondary">
                            {verifyingDestination ? "Checking" : "Verify"}
                          </Button>
                        </div>
                      </label>
                    ) : null}

                    {destinationVerification ? <p className={destinationVerification.status === "coordinates" ? styles.verificationSuccess : styles.verificationNotice}>{destinationVerification.message}</p> : null}

                    {(destinationEntryMode === "manual" || destinationPlaceId || destinationLatitude || destinationLongitude) ? (
                      <div className={styles.entryReviewFields}>
                        <label><span>Destination name</span><input onChange={(event) => setDestinationLabel(event.target.value)} required value={destinationLabel} /></label>
                        <label><span>Country code</span><input maxLength={2} onChange={(event) => setDestinationCountryCode(event.target.value.toUpperCase())} placeholder="ES" value={destinationCountryCode} /></label>
                        {destinationEntryMode === "manual" ? (
                          <div className={styles.coordinateFields}>
                            <label><span>Latitude</span><input inputMode="decimal" onChange={(event) => setDestinationLatitude(event.target.value)} required value={destinationLatitude} /></label>
                            <label><span>Longitude</span><input inputMode="decimal" onChange={(event) => setDestinationLongitude(event.target.value)} required value={destinationLongitude} /></label>
                          </div>
                        ) : destinationEntryMode !== "saved" ? (
                          <details className={styles.advancedPlaceFields} onToggle={(event) => setDestinationAdvancedOpen(event.currentTarget.open)} open={destinationAdvancedOpen}>
                            <summary>Resolved coordinates</summary>
                            <div className={styles.coordinateFields}>
                              <label><span>Latitude</span><input inputMode="decimal" onChange={(event) => setDestinationLatitude(event.target.value)} required value={destinationLatitude} /></label>
                              <label><span>Longitude</span><input inputMode="decimal" onChange={(event) => setDestinationLongitude(event.target.value)} required value={destinationLongitude} /></label>
                            </div>
                          </details>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                  {destinationError ? <p className={styles.formError}>{destinationError}</p> : null}
                  <div className={styles.entryDialogActions}>
                    <Button disabled={savingDestination} onClick={closeDestinationDialog} type="button" variant="secondary">Cancel</Button>
                    <Button
                      disabled={savingDestination || !destinationLabel.trim() || (
                        destinationEntryMode === "saved" ? !destinationPlaceId :
                        destinationEntryMode === "google" ? !destinationLatitude || !destinationLongitude :
                        destinationEntryMode === "url" ? destinationVerification?.status !== "coordinates" :
                        !destinationLatitude || !destinationLongitude
                      )}
                      icon={savingDestination ? Save : Plus}
                      type="submit"
                    >{savingDestination ? "Saving" : "Add destination"}</Button>
                  </div>
                </form>
              </div>
            ) : null}

            {placeDialogOpen ? (
              <div className={`${styles.v2ModalOverlay} ${styles.entryDialogOverlay}`} onMouseDown={(event) => { if (event.target === event.currentTarget) closePlaceDialog(); }}>
                <form
                  aria-label="Add saved place"
                  aria-modal="true"
                  className={`${styles.v2Modal} ${styles.entryDialog} ${styles.integrationForm}`}
                  data-entry-dialog="open"
                  onSubmit={addPlace}
                  role="dialog"
                >
                  <div className={styles.entryDialogHeader}>
                    <div><span className={styles.eyebrow}>Place library</span><h2>Add saved place</h2><p>Save an exact point so it can be reused by timeline items.</p></div>
                    <button aria-label="Close add saved place" className={styles.dialogCloseButton} onClick={closePlaceDialog} type="button"><X aria-hidden="true" size={18} /></button>
                  </div>
                  <EntryModeSwitch
                    label="Saved place source"
                    modes={[
                      ...(googleMapsApiKey ? [{ value: "google" as const, label: "Google" }] : []),
                      { value: "url", label: "Maps URL" },
                      { value: "manual", label: "Manual" },
                    ]}
                    onChange={changePlaceMode}
                    value={placeEntryMode}
                  />
                  <div className={styles.entryDialogBody}>
                    {placeEntryMode === "google" && googleMapsApiKey ? (
                      <div className={styles.googlePlaceField}><span>Search Google Places</span><GooglePlaceAutocomplete apiKey={googleMapsApiKey} onSelect={selectGooglePlace} /></div>
                    ) : null}
                    {placeEntryMode === "url" ? (
                      <label>
                        <span>Maps URL</span>
                        <div className={styles.mapUrlField}>
                          <input onChange={(event) => {
                            setPlaceMapsUrl(event.target.value);
                            setPlaceVerification(null);
                            setGooglePlace(null);
                            setPlaceName("");
                            setPlaceAddress("");
                            setPlaceLatitude("");
                            setPlaceLongitude("");
                          }} placeholder="https://maps.google.com/..." type="url" value={placeMapsUrl} />
                          <Button disabled={!placeMapsUrl || verifyingPlace} icon={ScanSearch} onClick={verifyPlaceMapsUrl} type="button" variant="secondary">{verifyingPlace ? "Checking" : "Verify"}</Button>
                        </div>
                      </label>
                    ) : null}
                    {placeVerification ? <p className={placeVerification.status === "coordinates" ? styles.verificationSuccess : styles.verificationNotice}>{placeVerification.message}</p> : null}
                    {(placeEntryMode === "manual" || googlePlace || placeVerification) ? (
                      <div className={styles.entryReviewFields}>
                        <label><span>Name</span><input onChange={(event) => setPlaceName(event.target.value)} required value={placeName} /></label>
                        <label><span>Address</span><input onChange={(event) => setPlaceAddress(event.target.value)} value={placeAddress} /></label>
                        <label><span>Category</span><select onChange={(event) => setPlaceCategory(event.target.value as TripPlaceCategory)} value={placeCategory}>{categories.map((category) => <option key={category} value={category}>{category}</option>)}</select></label>
                        <details className={styles.advancedPlaceFields}>
                          <summary>Coordinates</summary>
                          <div className={styles.coordinateFields}>
                            <label><span>Latitude</span><input inputMode="decimal" onChange={(event) => setPlaceLatitude(event.target.value)} value={placeLatitude} /></label>
                            <label><span>Longitude</span><input inputMode="decimal" onChange={(event) => setPlaceLongitude(event.target.value)} value={placeLongitude} /></label>
                          </div>
                        </details>
                      </div>
                    ) : null}
                  </div>
                  {placeError ? <p className={styles.formError}>{placeError}</p> : null}
                  <div className={styles.entryDialogActions}>
                    <Button disabled={savingPlace} onClick={closePlaceDialog} type="button" variant="secondary">Cancel</Button>
                    <Button disabled={savingPlace || !placeName.trim() || (placeEntryMode === "google" && !googlePlace) || (placeEntryMode === "url" && !placeVerification)} icon={savingPlace ? Save : Plus} type="submit">{savingPlace ? "Saving" : "Save place"}</Button>
                  </div>
                </form>
              </div>
            ) : null}

            {editingPlace ? (
              <div aria-label={`Edit ${editingPlace.label || editingPlace.place.name}`} aria-modal="true" className={styles.v2ModalOverlay} role="dialog">
                <form className={`${styles.v2Modal} ${styles.mediaEditModal} ${styles.placeEditModal}`} onSubmit={savePlaceEdit}>
                  <h2>Edit saved place</h2>
                  <p>Exact place details update everywhere this place is used, including existing timeline items and destinations.</p>
                  <label>
                    <span>Place name</span>
                    <input maxLength={255} onChange={(event) => setEditPlaceName(event.target.value)} required value={editPlaceName} />
                  </label>
                  <details className={styles.editLocationDetails}>
                    <summary>Location details</summary>
                    <label>
                      <span>Address</span>
                      <input onChange={(event) => setEditPlaceAddress(event.target.value)} value={editPlaceAddress} />
                    </label>
                    <div className={styles.coordinateFields}>
                      <label><span>Locality</span><input maxLength={255} onChange={(event) => setEditPlaceLocality(event.target.value)} value={editPlaceLocality} /></label>
                      <label><span>Country code</span><input maxLength={2} onChange={(event) => setEditPlaceCountryCode(event.target.value.toUpperCase())} placeholder="ES" value={editPlaceCountryCode} /></label>
                    </div>
                    <div className={styles.coordinateFields}>
                      <label><span>Latitude</span><input inputMode="decimal" onChange={(event) => setEditPlaceLatitude(event.target.value)} value={editPlaceLatitude} /></label>
                      <label><span>Longitude</span><input inputMode="decimal" onChange={(event) => setEditPlaceLongitude(event.target.value)} value={editPlaceLongitude} /></label>
                    </div>
                  </details>
                  <label>
                    <span>Display name for this trip</span>
                    <input onChange={(event) => setEditPlaceLabel(event.target.value)} placeholder={editingPlace.place.name} value={editPlaceLabel} />
                  </label>
                  <label>
                    <span>Category</span>
                    <select onChange={(event) => setEditPlaceCategory(event.target.value as TripPlaceCategory)} value={editPlaceCategory}>
                      {categories.map((category) => <option key={category} value={category}>{category}</option>)}
                    </select>
                  </label>
                  <label>
                    <span>Notes</span>
                    <textarea onChange={(event) => setEditPlaceNotes(event.target.value)} rows={4} value={editPlaceNotes} />
                  </label>
                  <p>Display name, category, and notes apply only to this trip. Google provider identity stays protected; clearing an overridden location field restores its provider value.</p>
                  {placeManagementError ? <p className={styles.formError}>{placeManagementError}</p> : null}
                  <div>
                    <Button disabled={savingPlaceEdit} onClick={() => setEditingPlace(null)} type="button" variant="secondary">Cancel</Button>
                    <Button disabled={savingPlaceEdit} icon={Save} type="submit">{savingPlaceEdit ? "Saving" : "Save place"}</Button>
                  </div>
                </form>
              </div>
            ) : null}

            {pendingDestinationDelete ? (
              <div aria-label={`Remove ${pendingDestinationDelete.label}`} aria-modal="true" className={styles.v2ModalOverlay} role="dialog">
                <div className={styles.v2ConfirmDialog}>
                  <h2>Remove this destination?</h2>
                  <p>{pendingDestinationDelete.label} will no longer appear in this trip&apos;s globe route. Saved places and timeline items are not removed.</p>
                  {destinationError ? <p className={styles.formError}>{destinationError}</p> : null}
                  <div className={styles.headingActions}>
                    <Button disabled={Boolean(deletingDestinationId)} onClick={() => setPendingDestinationDelete(null)} variant="secondary">Cancel</Button>
                    <Button disabled={Boolean(deletingDestinationId)} icon={Trash2} onClick={() => void deleteDestination()} variant="danger">{deletingDestinationId ? "Removing" : "Remove destination"}</Button>
                  </div>
                </div>
              </div>
            ) : null}

            {pendingPlaceDelete ? (
              <div aria-label={`Delete ${pendingPlaceDelete.label || pendingPlaceDelete.place.name}`} aria-modal="true" className={styles.v2ModalOverlay} role="dialog">
                <div className={styles.v2ConfirmDialog}>
                  <h2>Delete this saved place?</h2>
                  <p>This removes {pendingPlaceDelete.label || pendingPlaceDelete.place.name} from this trip&apos;s place library. Existing timeline items, destinations, and media using the location will remain unchanged.</p>
                  {placeManagementError ? <p className={styles.formError}>{placeManagementError}</p> : null}
                  <div className={styles.headingActions}>
                    <Button disabled={deletingPlace} onClick={() => setPendingPlaceDelete(null)} variant="secondary">Cancel</Button>
                    <Button disabled={deletingPlace} icon={Trash2} onClick={() => void deleteSavedPlace()} variant="danger">{deletingPlace ? "Deleting" : "Delete place"}</Button>
                  </div>
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
