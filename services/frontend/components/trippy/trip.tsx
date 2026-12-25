"use client";

import {
  AlertTriangle, CalendarDays, ChevronDown, ChevronUp, Download, ImageIcon, ListChecks, Map, Pencil, Plus, Printer, Save, ScanSearch, Share2, Ticket, Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { Fragment, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";

import type { DestinationCandidate, MapsUrlVerification, TimelineItem, TripDestination, TripMapDataResponse, TripOverviewResponse, TripPlace, TripPlaceCategory } from "../../types";
import { PlaceDialog } from "../forms/place-dialog";
import { placeCategories as categories } from "../../lib/place-categories";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { buildTimelineActionRows } from "../../lib/timeline-action-language";
import type { TimelineActionRow } from "../../lib/timeline-action-language";
import { normalizeCoordinate, normalizeCoordinatePair } from "../../lib/coordinates";
import { DISPLAY_LOCALE, zoneAbbreviation } from "../../lib/formatters";
import { GoogleTripMap } from "./maps/google-trip-map";
import { GooglePlaceAutocomplete, type GooglePlaceSelection } from "./maps/google-place-autocomplete";
import styles from "./plan-screens.module.css";
import { localDateKey, missingDetailKeys, timelineLocation, timelineTime, timeStateFor, tripDateRange, tripMapDataToPlaces, tripStatus } from "./data";
import { NextUpCard } from "./next-up";
import { formatRequestError, MapAction, RequestSurface } from "./common";
import {
  Badge, Button, Columns, ConfirmDialog, Disclosure, Field, FieldGrid, FormMessage, IconButton, IconLink, Line, Lines, LinkButton, Menu, MissingHint, Note,
  PlaceTile, PlanDay, PlanGap, PlanList, PlanNow, PlanRow, SearchInput, Section, Segmented, SelectInput, Sheet, StatePanel, TextareaInput, TextInput, TypeTile,
  type SelectOption,
} from "../kit";
import { Shell } from "../layout/shell";
import { PageHeading } from "../layout/page-heading";
import type { PageAction } from "../layout/page-chrome";

const compactListLimit = 5;

type DestinationEntryMode = "saved" | "google" | "url" | "manual";

const dayHeadingFormatter = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
  weekday: "long",
  month: "short",
  day: "numeric",
});

const dateKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function timelineAnchor(item: TimelineItem) {
  return item.be_there_at || item.start_at || item.end_at;
}

function timelineDisplayAnchor(item: TimelineItem) {
  return timelineAnchor(item) || item.display_anchor_at;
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

/**
 * Finds a departure's arrival anywhere in the list, not just next to it.
 *
 * Pairing used to look only at the following item, so anything that sorted
 * between the two — an item with a time inside the flight, or one placed
 * against it — split the leg into two cards with a gap between them. That gap
 * then offered to add an activity during a flight, which is not a thing you can
 * do at 30,000 feet.
 */
function findArrivalIndex(departure: TimelineItem, items: TimelineItem[], from: number) {
  for (let index = from; index < items.length; index += 1) {
    if (isMatchingArrival(departure, items[index])) {
      return index;
    }
  }
  return -1;
}

function buildTimelineEntries(source: TimelineItem[]) {
  const items = [...source];
  const entries: TimelineDisplayEntry[] = [];
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    if (isTravelDeparture(item)) {
      const arrivalIndex = findArrivalIndex(item, items, index + 1);
      if (arrivalIndex !== -1) {
        const arrival = items[arrivalIndex];
        entries.push({
          key: `${item.plan}:${item.sequence}`,
          kind: "travel_leg",
          primary: item,
          secondary: arrival,
          gapSource: arrival,
        });
        // Anything that sorted inside the leg keeps its place; only the arrival
        // is consumed, wherever it was.
        items.splice(arrivalIndex, 1);
        continue;
      }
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
 * Where the current moment sits in the timeline. When now falls inside a gap it
 * is placed at the real fraction through it rather than merely between two
 * items; the gap holding it is the one that gets extra height.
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

/** Where an item is: two named ends, or a single place. */
type TimelinePlace =
  | { kind: "route"; origin: string; destination: string; text: string }
  | { kind: "place"; text: string };

/**
 * The place line under a title, when it says something the title does not.
 *
 * A stay entered with the hotel name as both its title and its location printed
 * that name twice, one line under the other. A travel leg was worse: the title
 * already reads "Tirana to Valencia flight", this line repeated the city pair,
 * and the depart/arrive milestones named both endpoints again — the same two
 * cities three times in one card. The milestones carry the endpoints with their
 * times, so they win and this line is dropped for travel.
 *
 * The comparison runs on `text`, which joins a route with the word "to" rather
 * than the arrow the card draws: an arrow never appears in a generated title,
 * so matching on it found nothing to drop.
 */
function timelineSubtitle(
  entry: TimelineDisplayEntry,
  item: TimelineItem,
  placeName: (id: string | null) => string | null,
): TimelinePlace | null {
  if (entry.kind === "travel_leg") {
    return null;
  }
  const title = timelineItemTitle(item);
  const place = timelinePrimaryPlace(item, placeName);
  if (!place) {
    return null;
  }
  const normalize = (value: string) => value.toLowerCase().replace(/\s+/g, " ").trim();
  return normalize(title).includes(normalize(place.text)) ? null : place;
}

/**
 * A saved place's own name beats the endpoint text stored on the item, which
 * is usually the locality — "Köln" for both ends of an airport-to-hotel run.
 * The detail page already resolves endpoints this way.
 */
function timelinePrimaryPlace(
  item: TimelineItem,
  placeName: (id: string | null) => string | null,
): TimelinePlace | null {
  const origin = placeName(item.origin_place) || item.origin_name;
  const destination = placeName(item.destination_place) || item.destination_name;
  if (origin && destination) {
    return { kind: "route", origin, destination, text: `${origin} to ${destination}` };
  }
  // Only the route ends are resolved through the place library. A single
  // location already reads as the venue rather than the city, so it is left
  // exactly as it was.
  const single = timelineLocation(item);
  return single ? { kind: "place", text: single } : null;
}

function missingDetailsForEntry(entry: TimelineDisplayEntry) {
  return Array.from(new Set(entry.secondary
    ? [...missingDetailKeys(entry.primary), ...missingDetailKeys(entry.secondary)]
    : missingDetailKeys(entry.primary)));
}

/** How long a leg takes. */
function travelDuration(departure: TimelineItem, arrival: TimelineItem | undefined) {
  if (!departure.start_at || !arrival?.start_at) return null;
  const minutes = Math.round((new Date(arrival.start_at).getTime() - new Date(departure.start_at).getTime()) / 60000);
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  if (!hours) return `${remaining}m`;
  return `${hours}h${remaining ? ` ${remaining}m` : ""}`;
}

/**
 * Reads an occurrence's times in the zone it happens in.
 *
 * The default formatter uses the viewer's zone, which is right for anything
 * that happens where they are and wrong for the far end of a flight. The zone
 * is derived server-side from the endpoint place's coordinates; without one
 * this falls back to the viewer's zone, which is the previous behaviour.
 */
function zonedTimeFormatter(item: TimelineItem) {
  const formatter = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
    hour: "numeric",
    minute: "2-digit",
    timeZone: item.timezone || undefined,
  });
  return (value: string) => formatter.format(new Date(value));
}

function gapDurationLabel(minutes: number) {
  const total = Math.abs(minutes);
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const remaining = total % 60;
  // Past a day, hours alone stop meaning anything: "1424h 20m" is a number to
  // decode, "59d 8h 20m" is a length of time.
  const parts = [
    days ? `${days}d` : null,
    hours ? `${hours}h` : null,
    remaining && !days ? `${remaining}m` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" ") : `${remaining}m`;
}

/**
 * What a gap with nothing to act on says. A night is a night, not "16h free":
 * the hours only matter while you are awake to use them.
 */
function freeGapCopy(item: TimelineItem, minutes: number) {
  const end = item.end_at || item.start_at || item.be_there_at;
  if (end && minutes < 1440) {
    const from = new Date(end);
    const until = new Date(from.getTime() + minutes * 60000);
    if (dateKeyFormatter.format(from) !== dateKeyFormatter.format(until)) return { duration: null, note: "Overnight" };
  }
  return { duration: gapDurationLabel(minutes), note: "free" };
}

function timelineItemTitle(item: TimelineItem) {
  return item.title_override || (item.occurrence_kind === "legacy" ? item.title : item.display_title);
}

function googleMapsPlaceHref(place: TripPlace) {
  const latitude = place.place.effective_latitude;
  const longitude = place.place.effective_longitude;
  const query = latitude && longitude
    ? `${latitude},${longitude}`
    : place.place.effective_address || place.label || place.place.name;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/**
 * Opens the plan form for a gap, carrying the two items either side of it.
 *
 * The form reads the gap's start time and both items' places from them (see
 * `buildQuickAddPreset`); with only a template it opened blank. `items` is the
 * list the backend measured the gap over, so the next one is the gap's end.
 */
function gapActionHref(tripId: string, item: TimelineItem, items: readonly TimelineItem[]) {
  const template = item.gap_after?.label === "free_time" ? "activity" : "transport";
  const params = new URLSearchParams({ template, after: item.id });
  const index = items.findIndex((candidate) => candidate.id === item.id);
  const next = index >= 0 ? items[index + 1] : undefined;
  if (next) params.set("before", next.id);
  return `/trips/${tripId}/timeline/new?${params.toString()}`;
}

/** The calendar date an instant falls on, in a given zone, as `YYYY-MM-DD`. */
function calendarDay(value: string, timeZone?: string | null) {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: timeZone || undefined,
  }).format(new Date(value));
}

/**
 * Whole days between the two ends of a span, each counted where it happens.
 *
 * The marker annotates the times on screen, so it has to agree with them. An
 * overnight flight landing at 01:00 local crosses midnight for the traveller
 * even when it does not in the viewer's zone, and the reverse is just as
 * possible eastbound.
 */
function dayOffset(from: TimelineActionRow, to: TimelineActionRow) {
  const startDay = Date.parse(`${calendarDay(from.timestamp, from.timeZone)}T00:00:00Z`);
  const endDay = Date.parse(`${calendarDay(to.timestamp, to.timeZone)}T00:00:00Z`);
  const days = Math.round((endDay - startDay) / 86400000);
  return days > 0 ? days : 0;
}

type TimelineSegment =
  | { kind: "span"; from: TimelineActionRow; to: TimelineActionRow }
  | { kind: "moment"; row: TimelineActionRow };

/**
 * Names the zone on each end of a span, but only when the two read differently.
 *
 * "11:00 PM to 1:30 AM" reads as two and a half hours whichever zones those
 * are in, so a leg that crosses one needs its ends named or the number is a
 * lie. The test is the label, not the zone id: Madrid and Tirane are different
 * zones that both show GMT+2, and printing that twice explains nothing while
 * implying something was corrected. Same-reading spans stay bare, which is
 * every stay, meal and activity in the trip.
 */
function spanZoneLabels(from: TimelineActionRow, to: TimelineActionRow) {
  const fromLabel = zoneAbbreviation(from.timestamp, from.timeZone);
  const toLabel = zoneAbbreviation(to.timestamp, to.timeZone);
  if (!fromLabel || !toLabel || fromLabel === toLabel) {
    return null;
  }
  return { from: fromLabel, to: toLabel };
}

/**
 * Groups the rulebook's rows into spans and single moments.
 *
 * Two consecutive rows become a span when the second is later than the first
 * and the first is not a deadline — a deadline is a point you must beat, never
 * the opening of a window. Everything else stays a moment.
 *
 * `consumedFirst` tells the caller whether row 0 ended up inside a span. Row 0
 * normally goes to the gutter above the card, but when it opens a window the
 * span owns it, and the gutter drops its label so the same words are not read
 * twice.
 */
const categoryOptions: SelectOption[] = categories.map((category) => ({
  value: category,
  label: category,
}));

function buildTimelineSegments(rows: TimelineActionRow[]) {
  const segments: TimelineSegment[] = [];
  let consumedFirst = false;

  for (let index = 0; index < rows.length;) {
    const from = rows[index];
    const to = rows[index + 1];
    const spans = to
      && from.tone !== "warning"
      && Date.parse(from.timestamp) < Date.parse(to.timestamp);

    if (spans) {
      segments.push({ kind: "span", from, to });
      consumedFirst = consumedFirst || index === 0;
      index += 2;
      continue;
    }

    segments.push({ kind: "moment", row: from });
    index += 1;
  }

  return { segments, consumedFirst };
}

/** "Lands 11:45 CET +1": one end of a span, with its zone and day if they differ. */
function endText(row: TimelineActionRow, zone: string | null, days = 0) {
  return `${row.label} ${row.value}${zone ? ` ${zone}` : ""}${days ? ` (+${days} day${days === 1 ? "" : "s"})` : ""}`;
}

/**
 * Every time an item asks something of you, as words.
 *
 * The rulebook lives in lib/timeline-action-language.ts and names each moment
 * by its role ("Departs", "Check in", "Lands"), so the line reads the same for
 * a flight, a stay and a reminder. The time in the row's own column is left
 * out here rather than said twice.
 */
function timesText(segments: TimelineSegment[], firstShown: boolean) {
  return segments.map((segment, index) => {
    if (segment.kind === "moment") return `${segment.row.label} ${segment.row.value}`;
    const zones = spanZoneLabels(segment.from, segment.to);
    const to = endText(segment.to, zones?.to ?? null, dayOffset(segment.from, segment.to));
    return firstShown && index === 0 ? to : `${endText(segment.from, zones?.from ?? null)}, ${to.charAt(0).toLowerCase()}${to.slice(1)}`;
  });
}

/** True where the page has a second column to put the map in. */
function useWide() {
  return useSyncExternalStore(
    (listener) => {
      const query = window.matchMedia("(min-width: 1081px)");
      query.addEventListener("change", listener);
      return () => query.removeEventListener("change", listener);
    },
    () => window.matchMedia("(min-width: 1081px)").matches,
    () => true,
  );
}

export function TripPage({ tripId }: { tripId: string }) {
  const router = useRouter();
  const { authorizedRequest, isAuthenticated, ready } = useAuth();
  const [overview, setOverview] = useState<TripOverviewResponse | null>(null);
  const [mapData, setMapData] = useState<TripMapDataResponse | null>(null);
  // Phone trip mode: the map folded to a strip and earlier days folded away,
  // each one tap from coming back (see trip-mode.module.css).
  const [mapExpanded, setMapExpanded] = useState(false);
  const [showEarlierDays, setShowEarlierDays] = useState(false);
  const [destinationCandidates, setDestinationCandidates] = useState<DestinationCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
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
  const [destinationVerification, setDestinationVerification] = useState<MapsUrlVerification | null>(null);
  const [verifyingDestination, setVerifyingDestination] = useState(false);
  const [deletingDestinationId, setDeletingDestinationId] = useState<string | null>(null);
  const [pendingDestinationDelete, setPendingDestinationDelete] = useState<TripDestination | null>(null);
  const [destinationDialogOpen, setDestinationDialogOpen] = useState(false);
  const [destinationEntryMode, setDestinationEntryMode] = useState<DestinationEntryMode>("manual");
  const [destinationListExpanded, setDestinationListExpanded] = useState(false);
  const [destinationSearch, setDestinationSearch] = useState("");
  const [placeDialogOpen, setPlaceDialogOpen] = useState(false);
  const [placeListExpanded, setPlaceListExpanded] = useState(false);
  const [placeSearch, setPlaceSearch] = useState("");
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const googleMapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const wide = useWide();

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
  // Timeline items carry endpoint places as bare ids. Resolving them here is
  // what turns "Köln → Köln" into the two places actually involved; until the
  // map data arrives it returns null and the stored endpoint text stands in.
  const placeNames = useMemo(
    () => Object.fromEntries((mapData?.places ?? []).map((tripPlace) => [
      tripPlace.place.id,
      tripPlace.label || tripPlace.place.name,
    ])) as Record<string, string>,
    [mapData],
  );
  const placeName = useCallback(
    (placeId: string | null) => (placeId ? placeNames[placeId] ?? null : null),
    [placeNames],
  );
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
  const savedDestinationOptions = useMemo<SelectOption[]>(
    () => otherAvailableDestinationPlaces.map((tripPlace) => ({
      value: tripPlace.place.id,
      label: tripPlace.place.effective_locality_name || tripPlace.label || tripPlace.place.name,
    })),
    [otherAvailableDestinationPlaces],
  );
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
    () => (overview?.items ?? []).reduce((sum, item) => sum + missingDetailKeys(item).length, 0),
    [overview?.items],
  );
  const tightGapCount = overview?.summary.tight_gap_warnings.length ?? 0;
  const nextItem = overview?.summary.next_upcoming_item ?? null;
  const isCurrent = Boolean(trip && tripStatus(trip) === "Current");
  const nextFullItem = nextItem ? overview?.items.find((item) => item.id === nextItem.id) ?? null : null;
  // During the trip the timeline opens at today on a phone; days before it
  // fold behind one button. Dated groups only: "Flexible timing" always shows.
  const todayKey = localDateKey(new Date(now));
  const earlierDayCount = isCurrent
    ? timelineGroups.filter((group) => group.key !== "flexible" && group.key < todayKey).length
    : 0;

  function resetDestinationDraft() {
    setDestinationPlaceId("");
    setDestinationLabel("");
    setDestinationCountryCode("");
    setDestinationMapsUrl("");
    setDestinationLatitude("");
    setDestinationLongitude("");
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
  }

  function openPlaceDialog() {
    setPlaceDialogOpen(true);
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


  const selectGoogleDestination = useCallback((selection: GooglePlaceSelection) => {
    setDestinationPlaceId("");
    setDestinationLabel(selection.locality || selection.name);
    setDestinationCountryCode(selection.countryCode.toUpperCase());
    setDestinationLatitude(normalizeCoordinate(selection.latitude, "latitude"));
    setDestinationLongitude(normalizeCoordinate(selection.longitude, "longitude"));
    setDestinationVerification(null);
    setDestinationError(null);
  }, []);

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

  /**
   * The trip's actions, declared once: buttons beside the title, icons in the
   * phone's bar, and whatever is not marked behind the dots on both.
   */
  const tripActions: PageAction[] = trip ? [
    ...(canEdit ? [{
      id: "add-item",
      label: "Add",
      icon: Plus,
      href: `/trips/${trip.id}/timeline/new`,
      weight: "primary" as const,
    }] : []),
    {
      id: "calendar",
      label: calendarLoading ? "Exporting" : "Calendar",
      icon: Download,
      onClick: () => void downloadCalendar(),
      disabled: calendarLoading,
    },
    { id: "print", label: "Print", icon: Printer, href: `/trips/${trip.id}/print` },
    ...(trip.is_owner ? [{
      id: "share",
      label: "Share",
      icon: Share2,
      href: `/trips/${trip.id}/sharing`,
      weight: "shown" as const,
    }] : []),
    { id: "memories", label: "Memories", icon: ImageIcon, href: `/trips/${trip.id}/memories` },
    ...(canEdit ? [{
      id: "edit-trip",
      label: "Edit trip",
      icon: Pencil,
      href: `/trips/${trip.id}/edit`,
    }] : []),
  ] : [];

  /** One row of the plan, the gap after it, and the present moment where it falls. */
  function renderEntry(entry: TimelineDisplayEntry) {
    const item = entry.kind === "travel_leg" && entry.primary.status === "completed" && entry.secondary?.status !== "completed"
      ? entry.secondary ?? entry.primary
      : entry.primary;
    // A travel leg is two occurrences, so its rows are both sets in order, and
    // each is read in its own zone: showing both ends in the viewer's zone is
    // what made a flight look longer than it is.
    const actionRows = entry.kind === "travel_leg"
      ? [
        ...buildTimelineActionRows(entry.primary, zonedTimeFormatter(entry.primary)),
        ...(entry.secondary ? buildTimelineActionRows(entry.secondary, zonedTimeFormatter(entry.secondary)) : []),
      ]
      : buildTimelineActionRows(item, zonedTimeFormatter(item));
    const first = actionRows[0] ?? null;
    const { segments, consumedFirst } = buildTimelineSegments(actionRows);
    const subtitle = timelineSubtitle(entry, item, placeName);
    const duration = entry.kind === "travel_leg" ? travelDuration(entry.primary, entry.secondary) : null;
    const meta = [subtitle?.text, ...timesText(consumedFirst ? segments : segments.slice(1), consumedFirst), duration].filter(Boolean).join(" · ");
    const state = isCurrent ? timeStateFor(item, now, nextFullItem?.id ?? null) : "later";
    const missing = state === "past" ? [] : missingDetailsForEntry(entry);
    const ticketHref = item.primary_ticket_url
      ?? (item.primary_ticket_attachment ? `/api/proxy/attachments/${item.primary_ticket_attachment.id}/download/` : null);
    const gap = entry.gapSource.gap_after;
    const free = gap?.label === "free_time" ? freeGapCopy(entry.gapSource, gap.minutes) : null;
    const nowInGap = nowPlacement?.kind === "gap" && nowPlacement.entryKey === entry.key ? { fraction: nowPlacement.fraction, label: nowLabel } : undefined;

    return (
      <Fragment key={entry.key}>
        <PlanRow
          href={`/trips/${tripId}/timeline/${item.id}`}
          meta={meta || undefined}
          state={state}
          tile={<TypeTile state={state === "past" ? "past" : state === "now" || state === "next" ? "now" : undefined} type={item.type} />}
          time={first?.value || timelineTime(item)}
          // Said only when the time is not simply when it starts.
          timeNote={first && first.tone === "warning" ? first.label : undefined}
          title={timelineItemTitle(entry.kind === "travel_leg" ? entry.primary : item)}
          trailing={ticketHref || item.maps_url || item.directions_url ? (
            <>
              {ticketHref ? <LinkButton compact href={ticketHref} icon={Ticket} rel="noreferrer" target="_blank" title="Ticket" variant="secondary">Ticket</LinkButton> : null}
              <MapAction compact source={item} />
            </>
          ) : null}
        >
          {missing.length ? missing.map((what) => <MissingHint key={what} what={what} />) : null}
        </PlanRow>
        {nowPlacement?.kind === "after" && nowPlacement.entryKey === entry.key && isCurrent ? <PlanNow label={nowLabel} /> : null}
        {gap ? (
          <PlanGap
            action={canEdit && (nowInGap || !free || free.duration) ? (
              <LinkButton compact href={gapActionHref(tripId, entry.gapSource, overview?.items ?? [])} variant="quiet">
                {free ? "Add something" : "Plan the way"}
              </LinkButton>
            ) : null}
            kind={free ? (free.duration ? "free" : "overnight") : gap.label === "tight" ? "tight" : "overlap"}
            now={isCurrent ? nowInGap : undefined}
          >
            {free
              ? [free.duration, free.note].filter(Boolean).join(" ")
              : gap.label === "tight" ? `Tight: ${gapDurationLabel(gap.minutes)} to connect` : `Overlaps the next one by ${gapDurationLabel(gap.minutes)}`}
          </PlanGap>
        ) : null}
      </Fragment>
    );
  }

  const mapBlock = (
    <div className={styles.map}>
      {wide || mapExpanded ? (
        loading ? null : mapPlaces.length ? (
          <div className={styles.mapFrame}>
            <GoogleTripMap compact onBack={() => router.push("/globe")} places={mapPlaces} tripId={tripId} />
          </div>
        ) : <Note>No located places yet. Confirmed places will appear on a map here.</Note>
      ) : null}
      {wide ? null : (
        <Button icon={Map} onClick={() => setMapExpanded((value) => !value)} variant="secondary" wide>
          {mapExpanded ? "Hide the map" : "Show the map"}
        </Button>
      )}
    </div>
  );

  return (
    <AuthGuard>
      <Shell busy={loading} currentTrip={trip}>
        {trip ? (
          <PageHeading
            copy={trip.description || mapData?.destinations.map((item) => item.label).join(" · ") || trip.main_location || "Destinations can be added when plans become firm."}
            eyebrow={tripDateRange(trip)}
            pageActions={tripActions}
            status={isCurrent ? <Badge tone="now">You are here</Badge> : <Badge>{tripStatus(trip)}</Badge>}
            subtitle={tripDateRange(trip)}
            title={trip.title}
          />
        ) : null}
        {calendarError ? <FormMessage>{calendarError}</FormMessage> : null}

        {!loading && error ? (
          <RequestSurface error={error} noun="trip" onRetry={() => setReloadKey((value) => value + 1)} state="error" />
        ) : null}

        {!loading && !error && trip && overview && mapData ? (
          <>
            <Columns
              aside={(
                <>
                  {wide ? mapBlock : null}

                  <Section
                    actions={canEdit ? <Button compact icon={Plus} onClick={openDestinationDialog} variant="quiet">Add</Button> : null}
                    note={mapData.destinations.length || undefined}
                    title="Destinations"
                  >
                    {destinationListExpanded ? (
                      <SearchInput aria-label="Search destinations" onChange={(event) => setDestinationSearch(event.target.value)} placeholder="Search destinations" type="search" value={destinationSearch} />
                    ) : null}
                    <Lines>
                      {visibleDestinations.map((destination) => (
                        <Line
                          key={destination.id}
                          leading={<PlaceTile category="city" />}
                          meta={destination.country_code || destination.place?.effective_locality_name || undefined}
                          title={destination.label}
                          trailing={canEdit ? <IconButton icon={Trash2} label={`Remove ${destination.label}`} onClick={() => setPendingDestinationDelete(destination)} /> : null}
                        />
                      ))}
                    </Lines>
                    {!mapData.destinations.length ? <Note>The cities this trip shows on the globe. Add the main one to start.</Note> : null}
                    {mapData.destinations.length && !visibleDestinations.length ? <Note>No destinations match your search.</Note> : null}
                    {mapData.destinations.length > compactListLimit ? (
                      <Button
                        onClick={() => {
                          setDestinationListExpanded((current) => !current);
                          setDestinationSearch("");
                        }}
                        variant="secondary"
                      >
                        {destinationListExpanded ? "Show fewer" : `Show all ${mapData.destinations.length}`}
                      </Button>
                    ) : null}
                  </Section>

                  <Section
                    actions={canEdit ? <Button compact icon={Plus} onClick={openPlaceDialog} variant="quiet">Add</Button> : null}
                    note={mapData.places.length || undefined}
                    title="Saved places"
                  >
                    {placeListExpanded ? (
                      <SearchInput aria-label="Search saved places" onChange={(event) => setPlaceSearch(event.target.value)} placeholder="Search saved places" type="search" value={placeSearch} />
                    ) : null}
                    <Lines>
                      {visiblePlaces.map((tripPlace) => {
                        const label = tripPlace.label || tripPlace.place.name;
                        return (
                          <Line
                            href={googleMapsPlaceHref(tripPlace)}
                            key={tripPlace.id}
                            leading={<PlaceTile category={tripPlace.category} />}
                            meta={tripPlace.place.effective_address || tripPlace.place.effective_locality_name || "Address not set"}
                            title={label}
                            trailing={canEdit ? (
                              <Menu
                                actions={[
                                  { id: "edit", label: "Edit place", icon: Pencil, onClick: () => openPlaceEdit(tripPlace) },
                                  {
                                    id: "delete",
                                    label: "Delete place",
                                    icon: Trash2,
                                    danger: true,
                                    onClick: () => {
                                      setPendingPlaceDelete(tripPlace);
                                      setPlaceManagementError(null);
                                    },
                                  },
                                ]}
                                label={`Actions for ${label}`}
                                tone="ghost"
                              />
                            ) : null}
                          />
                        );
                      })}
                    </Lines>
                    {!mapData.places.length ? <Note>Hotels, stations and restaurants you save here can be picked when you add to the plan.</Note> : null}
                    {mapData.places.length && !visiblePlaces.length ? <Note>No saved places match your search.</Note> : null}
                    {mapData.places.length > compactListLimit ? (
                      <Button
                        onClick={() => {
                          setPlaceListExpanded((current) => !current);
                          setPlaceSearch("");
                        }}
                        variant="secondary"
                      >
                        {placeListExpanded ? "Show fewer" : `Show all ${mapData.places.length}`}
                      </Button>
                    ) : null}
                  </Section>
                </>
              )}
            >
              {isCurrent && nextFullItem ? <NextUpCard item={nextFullItem} now={now} tripId={trip.id} /> : null}
              {wide ? null : mapBlock}

              {tightGapCount || missingDetailCount ? (
                <Section title="To sort out">
                  <Lines>
                    {tightGapCount ? (
                      <Line
                        icon={AlertTriangle}
                        meta={overview.summary.tight_gap_warnings[0]?.text}
                        title={`${tightGapCount} tight connection${tightGapCount === 1 ? "" : "s"}`}
                      />
                    ) : null}
                    {missingDetailCount ? (
                      <Line
                        icon={ListChecks}
                        meta="Marked on the plan below"
                        title={`${missingDetailCount} missing detail${missingDetailCount === 1 ? "" : "s"}`}
                      />
                    ) : null}
                  </Lines>
                </Section>
              ) : null}

              <div>
                {nowPlacement?.kind === "before" && isCurrent ? <PlanList><PlanNow label={nowLabel} /></PlanList> : null}
                {earlierDayCount ? (
                  <Button
                    aria-expanded={showEarlierDays}
                    className={styles.earlier}
                    icon={showEarlierDays ? ChevronUp : ChevronDown}
                    onClick={() => setShowEarlierDays((value) => !value)}
                    variant="quiet"
                  >
                    {showEarlierDays ? "Hide earlier days" : `${earlierDayCount} earlier day${earlierDayCount === 1 ? "" : "s"}`}
                  </Button>
                ) : null}
                {timelineGroups
                  .filter((group) => !isCurrent || showEarlierDays || group.key === "flexible" || group.key >= todayKey)
                  .map((group) => (
                    <PlanDay
                      action={canEdit && group.key !== "flexible" ? (
                        /* Adds straight to this day: the form starts on its date. */
                        <IconLink href={`/trips/${tripId}/timeline/new?date=${group.key}`} icon={Plus} label={`Add on ${group.label}`} tone="ghost" />
                      ) : null}
                      key={group.key}
                      note={group.key === todayKey ? "Today" : undefined}
                      title={group.label}
                    >
                      <PlanList>
                        {group.entries.map((entry) => renderEntry(entry))}
                      </PlanList>
                    </PlanDay>
                  ))}
                {!overview.items.length ? (
                  <StatePanel
                    action={canEdit ? <LinkButton href={`/trips/${tripId}/timeline/new`} icon={Plus}>Add the first thing</LinkButton> : null}
                    icon={CalendarDays}
                    title="Nothing planned yet"
                  >
                    Start with what is booked: the flight there, or the first night.
                  </StatePanel>
                ) : null}
              </div>
            </Columns>

            {destinationDialogOpen ? (
              <Sheet
                footer={(
                  <Button
                    disabled={savingDestination || !destinationLabel.trim() || (
                      destinationEntryMode === "saved" ? !destinationPlaceId :
                      destinationEntryMode === "google" ? !destinationLatitude || !destinationLongitude :
                      destinationEntryMode === "url" ? destinationVerification?.status !== "coordinates" :
                      !destinationLatitude || !destinationLongitude
                    )}
                    icon={savingDestination ? Save : Plus}
                    type="submit"
                    wide
                  >
                    {savingDestination ? "Saving" : "Add destination"}
                  </Button>
                )}
                onClose={closeDestinationDialog}
                onSubmit={addDestination}
                title="Add a destination"
              >
                <p>A city or region this trip goes to. It shows on the globe.</p>
                <Segmented
                  label="Where the destination comes from"
                  onChange={changeDestinationMode}
                  options={[
                    { value: "saved" as const, label: "Saved" },
                    ...(googleMapsApiKey ? [{ value: "google" as const, label: "Google" }] : []),
                    { value: "url" as const, label: "Maps link" },
                    { value: "manual" as const, label: "By hand" },
                  ]}
                  value={destinationEntryMode}
                />

                {destinationEntryMode === "saved" ? (
                  <>
                    {destinationCandidates.length ? (
                      <Section title="From your plan">
                        <Lines>
                          {destinationCandidates.map((candidate) => (
                            <Line
                              key={`${candidate.label}-${candidate.country_code}`}
                              leading={<PlaceTile category="city" />}
                              meta={candidate.source_place_name}
                              title={candidate.label}
                              trailing={<Button disabled={savingDestination} onClick={() => void confirmDestination(candidate)} variant="secondary">Add</Button>}
                            />
                          ))}
                        </Lines>
                      </Section>
                    ) : null}
                    {otherAvailableDestinationPlaces.length ? (
                      <Field label={destinationCandidates.length ? "Other saved places" : "Saved place"}>
                        <SelectInput
                          options={savedDestinationOptions}
                          placeholder="Choose a place"
                          value={destinationPlaceId}
                          onValueChange={selectDestinationPlace}
                        />
                      </Field>
                    ) : null}
                    {!otherAvailableDestinationPlaces.length && !destinationCandidates.length ? <Note>No saved place has a location yet. Choose another way above.</Note> : null}
                  </>
                ) : null}

                {destinationEntryMode === "google" && googleMapsApiKey ? (
                  <Field group label="Search Google">
                    <GooglePlaceAutocomplete apiKey={googleMapsApiKey} onSelect={selectGoogleDestination} />
                  </Field>
                ) : null}

                {destinationEntryMode === "url" ? (
                  <>
                    <Field label="Maps link">
                      <TextInput
                        onChange={(event) => {
                          setDestinationMapsUrl(event.target.value);
                          setDestinationVerification(null);
                          setDestinationLabel("");
                          setDestinationCountryCode("");
                          setDestinationLatitude("");
                          setDestinationLongitude("");
                        }}
                        placeholder="https://maps.google.com/..."
                        type="url"
                        value={destinationMapsUrl}
                      />
                    </Field>
                    <Button disabled={!destinationMapsUrl || verifyingDestination} icon={ScanSearch} onClick={verifyDestinationMapsUrl} variant="secondary">
                      {verifyingDestination ? "Checking" : "Check the link"}
                    </Button>
                  </>
                ) : null}

                {destinationVerification ? (
                  <FormMessage tone={destinationVerification.status === "coordinates" ? "success" : "error"}>{destinationVerification.message}</FormMessage>
                ) : null}

                {(destinationEntryMode === "manual" || destinationPlaceId || destinationLatitude || destinationLongitude) ? (
                  <>
                    <Field label="Name">
                      <TextInput onChange={(event) => setDestinationLabel(event.target.value)} required value={destinationLabel} />
                    </Field>
                    <Field label="Country code">
                      <TextInput maxLength={2} onChange={(event) => setDestinationCountryCode(event.target.value.toUpperCase())} placeholder="ES" value={destinationCountryCode} />
                    </Field>
                    {destinationEntryMode === "saved" ? null : (
                      <FieldGrid>
                        <Field label="Latitude">
                          <TextInput inputMode="decimal" onChange={(event) => setDestinationLatitude(event.target.value)} required value={destinationLatitude} />
                        </Field>
                        <Field label="Longitude">
                          <TextInput inputMode="decimal" onChange={(event) => setDestinationLongitude(event.target.value)} required value={destinationLongitude} />
                        </Field>
                      </FieldGrid>
                    )}
                  </>
                ) : null}
                {destinationError ? <FormMessage>{destinationError}</FormMessage> : null}
              </Sheet>
            ) : null}

            <PlaceDialog
              open={placeDialogOpen}
              sequence={mapData?.places.length ?? 0}
              tripId={tripId}
              onClose={() => setPlaceDialogOpen(false)}
              onCreated={async () => {
                // Refetch rather than splice: the map data carries ordering and
                // derived fields this page renders from, not just the place.
                try {
                  const refreshed = await authorizedRequest<TripMapDataResponse>(`/trips/${tripId}/map-data/`);
                  setMapData(refreshed);
                } catch (refreshError) {
                  setPlaceManagementError(formatRequestError(refreshError, "Place saved, but the map did not refresh."));
                }
              }}
            />

            {editingPlace ? (
              <Sheet
                footer={<Button disabled={savingPlaceEdit} icon={Save} type="submit" wide>{savingPlaceEdit ? "Saving" : "Save place"}</Button>}
                onClose={() => setEditingPlace(null)}
                onSubmit={savePlaceEdit}
                title="Edit place"
              >
                <p>The name and location change everywhere this place is used. The rest is for this trip only.</p>
                <Field label="Place name">
                  <TextInput maxLength={255} onChange={(event) => setEditPlaceName(event.target.value)} required value={editPlaceName} />
                </Field>
                <Field label="Name on this trip">
                  <TextInput onChange={(event) => setEditPlaceLabel(event.target.value)} placeholder={editingPlace.place.name} value={editPlaceLabel} />
                </Field>
                <Field label="Category">
                  <SelectInput
                    options={categoryOptions}
                    value={editPlaceCategory}
                    onValueChange={(value) => setEditPlaceCategory(value as TripPlaceCategory)}
                  />
                </Field>
                <Field label="Notes">
                  <TextareaInput onChange={(event) => setEditPlaceNotes(event.target.value)} rows={4} value={editPlaceNotes} />
                </Field>
                <Disclosure summary="Clearing a field brings Google's value back" title="Location">
                  <Field label="Address">
                    <TextInput onChange={(event) => setEditPlaceAddress(event.target.value)} value={editPlaceAddress} />
                  </Field>
                  <FieldGrid>
                    <Field label="City or region">
                      <TextInput maxLength={255} onChange={(event) => setEditPlaceLocality(event.target.value)} value={editPlaceLocality} />
                    </Field>
                    <Field label="Country code">
                      <TextInput maxLength={2} onChange={(event) => setEditPlaceCountryCode(event.target.value.toUpperCase())} placeholder="ES" value={editPlaceCountryCode} />
                    </Field>
                    <Field label="Latitude">
                      <TextInput inputMode="decimal" onChange={(event) => setEditPlaceLatitude(event.target.value)} value={editPlaceLatitude} />
                    </Field>
                    <Field label="Longitude">
                      <TextInput inputMode="decimal" onChange={(event) => setEditPlaceLongitude(event.target.value)} value={editPlaceLongitude} />
                    </Field>
                  </FieldGrid>
                </Disclosure>
                {placeManagementError ? <FormMessage>{placeManagementError}</FormMessage> : null}
              </Sheet>
            ) : null}

            {pendingDestinationDelete ? (
              <ConfirmDialog
                body={`${pendingDestinationDelete.label} will no longer appear in this trip's globe route. Saved places and timeline items are not removed.`}
                busy={Boolean(deletingDestinationId)}
                busyLabel="Removing"
                confirmIcon={Trash2}
                confirmLabel="Remove destination"
                error={destinationError}
                onCancel={() => setPendingDestinationDelete(null)}
                onConfirm={() => void deleteDestination()}
                title="Remove this destination?"
              />
            ) : null}

            {pendingPlaceDelete ? (
              <ConfirmDialog
                body={`This removes ${pendingPlaceDelete.label || pendingPlaceDelete.place.name} from this trip's place library. Existing timeline items, destinations and media using the location are unchanged.`}
                busy={deletingPlace}
                busyLabel="Deleting"
                confirmIcon={Trash2}
                confirmLabel="Delete place"
                error={placeManagementError}
                onCancel={() => setPendingPlaceDelete(null)}
                onConfirm={() => void deleteSavedPlace()}
                title="Delete this saved place?"
              />
            ) : null}
          </>
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
