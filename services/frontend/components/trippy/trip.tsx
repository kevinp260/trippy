"use client";

import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ChevronDown,
  Download,
  ExternalLink,
  ListChecks,
  Map,
  MapPin,
  MoreVertical,
  MoveRight,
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
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { CSSProperties, FormEvent } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { DestinationCandidate, MapsUrlVerification, TimelineItem, TripDestination, TripMapDataResponse, TripOverviewResponse, TripPlace, TripPlaceCategory } from "../../types";
import { PlaceDialog } from "../forms/place-dialog";
import { placeCategories as categories } from "../../lib/place-categories";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { buildTimelineActionRows } from "../../lib/timeline-action-language";
import type { TimelineActionRow } from "../../lib/timeline-action-language";
import { normalizeCoordinate, normalizeCoordinatePair } from "../../lib/coordinates";
import { DISPLAY_LOCALE, zoneAbbreviation } from "../../lib/formatters";
import { SelectInput, type SelectOption } from "../forms/field-controls";
import { GoogleTripMap } from "./maps/google-trip-map";
import { GooglePlaceAutocomplete, type GooglePlaceSelection } from "./maps/google-place-autocomplete";
import styles from "./styles.module.css";
import { useDismissOnOutside } from "./use-dismiss-on-outside";
import { localDateKey, missingDetailKeys, timelineDate, timelineLocation, timelineTime, tripDateRange, tripMapDataToPlaces, tripStatus } from "./data";
import { NextUpCard } from "./next-up";
import tripMode from "./trip-mode.module.css";
import addStyles from "./add-item.module.css";
import { formatRequestError, MapAction, RequestSurface } from "./common";
import { ConfirmDialog } from "./confirm-dialog";
import { PlaceIcon, TravelIcon } from "./travel-components";
import { backTarget, Badge, Button, LinkButton, PageActionButtons, PageChrome, Shell } from "./ui";
import type { PageAction } from "./ui";

const compactListLimit = 5;

type DestinationEntryMode = "saved" | "google" | "url" | "manual";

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

const guideTimeFormatter = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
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

/** The trip page's wording for the shared rule in `missingDetailKeys`. */
function missingDetails(item: TimelineItem) {
  return missingDetailKeys(item).map((key) => (key === "ticket" ? "ticket/reference" : key));
}

function missingDetailsForEntry(entry: TimelineDisplayEntry) {
  return Array.from(new Set(entry.secondary
    ? [...missingDetails(entry.primary), ...missingDetails(entry.secondary)]
    : missingDetails(entry.primary)));
}

/** How long the span lasts. The span above it is already labelled "In transit",
 *  so this is the number alone rather than repeating the words. */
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

/**
 * Names the window two times bound, rather than repeating both their labels.
 *
 * "Departs 10:00" and "Lands 13:00" are one fact — a flight in the air — so the
 * card says so once and lets the two times sit at either end of it.
 */
function spanLabel(fromLabel: string) {
  if (/^(departs|leaves)$/i.test(fromLabel)) return "In transit";
  if (/^check[- ]in/i.test(fromLabel)) return "Check-in window";
  if (/^table at$/i.test(fromLabel)) return "Table";
  return "Runs";
}

/** How many days later the far end of a span falls, so a window crossing
 *  midnight says so the way a timetable does rather than in a sentence. */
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
  | { kind: "span"; label: string; from: TimelineActionRow; to: TimelineActionRow }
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
      segments.push({ kind: "span", label: spanLabel(from.label), from, to });
      consumedFirst = consumedFirst || index === 0;
      index += 2;
      continue;
    }

    segments.push({ kind: "moment", row: from });
    index += 1;
  }

  return { segments, consumedFirst };
}

/** One span: two times read as a from-to, in whatever zones they happen in. */
function TimelineSpanRow({ segment }: { segment: Extract<TimelineSegment, { kind: "span" }> }) {
  const zoneLabels = spanZoneLabels(segment.from, segment.to);
  const days = dayOffset(segment.from, segment.to);

  return (
    <div className={styles.timelineSpan}>
      <span className={styles.timelineSpanLabel}>{segment.label}</span>
      <span className={styles.timelineSpanTimes}>
        <strong>
          {segment.from.value}
          {zoneLabels ? <span className={styles.timelineSpanZone}>{zoneLabels.from}</span> : null}
        </strong>
        <span aria-hidden="true" className={styles.timelineSpanLine} />
        <span className={styles.visuallyHidden}>to</span>
        <strong>
          {segment.to.value}
          {zoneLabels ? <span className={styles.timelineSpanZone}>{zoneLabels.to}</span> : null}
          {days > 0 ? (
            <sup className={styles.timelineSpanNextDay}>
              +{days}
              <span className={styles.visuallyHidden}>
                {days === 1 ? " day later" : " days later"}
              </span>
            </sup>
          ) : null}
        </strong>
      </span>
    </div>
  );
}

/**
 * Every time an item asks something of you, in one shape.
 *
 * The rulebook lives in lib/timeline-action-language.ts: it switches on
 * occurrence_kind, not item type, and tags each row with what kind of moment it
 * is. This renders that tagging and nothing more, so a flight, a stay and a
 * reminder all read the same way:
 *
 *   warning  a deadline you have to beat   Be there, Check-out by, Due
 *   accent   the scheduled start           Departs, Check in, Table at
 *   neutral  an end or an opening          Lands, Ends, Check-in opens
 *
 * The label always names the role, so colour is never the only signal.
 */
function TimelineTimes({ segments }: { segments: TimelineSegment[] }) {
  if (segments.length === 0) {
    return null;
  }

  return (
    <div className={styles.timelineTimes}>
      {segments.map((segment) => (segment.kind === "span" ? (
        <TimelineSpanRow key={`${segment.from.timestamp}-${segment.to.timestamp}`} segment={segment} />
      ) : (
        <div
          className={styles.timelineTimeRow}
          data-role={segment.row.tone === "warning" ? "deadline" : segment.row.tone === "accent" ? "start" : "end"}
          key={`${segment.row.label}-${segment.row.timestamp}`}
        >
          <span>{segment.row.label}</span>
          <strong>{segment.row.value}</strong>
        </div>
      )))}
    </div>
  );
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
  const pathname = usePathname();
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
  const isCurrent = Boolean(trip && tripStatus(trip) === "Current");
  const nextFullItem = nextItem ? overview?.items.find((item) => item.id === nextItem.id) ?? null : null;
  // During the trip the timeline opens at today on a phone; days before it
  // fold behind one button. Dated groups only: "Flexible timing" always shows.
  const todayKey = localDateKey(new Date(now));
  const earlierDayCount = isCurrent
    ? timelineGroups.filter((group) => group.key !== "flexible" && group.key < todayKey).length
    : 0;

  useEffect(() => {
    // Only the destination dialog now: PlaceDialog brings its own trap, and
    // two effects managing body overflow and focus left the page unscrollable
    // after the place dialog closed.
    if (!destinationDialogOpen) return;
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
  }, [destinationDialogOpen]);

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

  /**
   * The trip's actions, declared once and rendered twice: as the button row
   * under the hero, and as the phone bar's two icons plus its overflow menu.
   *
   * The order is the one the desktop row has always had, so that row is
   * unchanged; the bar picks its two by the `primary` flag rather than by
   * position and the rest go to its overflow.
   */
  const tripActions: PageAction[] = trip ? [
    ...(canEdit ? [{
      id: "add-item",
      label: "Add item",
      icon: Plus,
      href: `/trips/${trip.id}/timeline/new`,
      variant: "primary" as const,
      primary: true,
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
    }] : []),
    { id: "memories", label: "Memories", icon: Map, href: `/trips/${trip.id}/memories` },
    ...(canEdit ? [{
      id: "edit-trip",
      label: "Edit trip",
      icon: Pencil,
      href: `/trips/${trip.id}/edit`,
      primary: true,
    }] : []),
  ] : [];

  // This page keeps its own hero rather than using PageHeading, so it publishes
  // through <PageChrome> below — a page component sits above the shell's
  // provider and cannot use the hook directly.
  const back = backTarget(pathname, trip);

  return (
    <AuthGuard>
      <Shell busy={loading} currentTrip={trip}>
        <PageChrome actions={tripActions} subtitle={trip ? tripDateRange(trip) : undefined} title={trip?.title} />
        {trip && isCurrent && nextFullItem ? (
          <div className={tripMode.tripLead}>
            <NextUpCard item={nextFullItem} now={now} tripId={trip.id} />
          </div>
        ) : null}
        {trip ? (
          <section className={styles.tripReferenceHeader}>
            <div className={styles.tripReferenceCopy}>
              {/* The hero keeps its own tertiary treatment; only where it goes
                  and what it is called come from the shared rule. */}
              {back ? (
                <span className={styles.wideOnlyBack}>
                  <LinkButton href={back.href} icon={ArrowLeft} variant="tertiary">{back.label}</LinkButton>
                </span>
              ) : null}
              <span className={styles.eyebrow}>{tripDateRange(trip)}</span>
              <div className={styles.tripReferenceTitle}>
                <h1 data-page-heading>{trip.title}</h1>
                <Badge tone={tripStatus(trip) === "Current" ? "info" : "neutral"}>{tripStatus(trip)}</Badge>
              </div>
              <p>{trip.description || mapData?.destinations.map((item) => item.label).join(" · ") || trip.main_location || "Destinations can be added when plans become firm."}</p>
              {/* Six buttons wrap to three rows on a phone, where the bar
                  carries them instead. */}
              <div className={styles.tripReferenceActions}>
                <PageActionButtons actions={tripActions} />
              </div>
              {calendarError ? <span className={styles.formError}>{calendarError}</span> : null}

              {overview && mapData ? (
                <>
                </>
              ) : null}
            </div>
            <div
              className={`${styles.tripReferenceMap} ${isCurrent ? (mapExpanded ? tripMode.mapExpanded : tripMode.mapCollapsed) : ""}`}
              id="trip-map"
            >
              {isCurrent ? (
                <button aria-controls="trip-map" aria-expanded={mapExpanded} className={tripMode.mapToggle} onClick={() => setMapExpanded((value) => !value)} type="button">
                  <Map aria-hidden="true" size={16} />{mapExpanded ? "Hide map" : "Show map"}
                </button>
              ) : null}
              {loading ? <div className={styles.tripMapState}>Loading trip map</div> : mapPlaces.length ? (
                <GoogleTripMap compact onBack={() => router.push("/globe")} places={mapPlaces} tripId={tripId} />
              ) : (
                <div className={styles.tripMapState}><MapPin aria-hidden="true" size={22} /><strong>No located places yet</strong><span>Confirmed places will appear here.</span></div>
              )}
            </div>
          </section>
        ) : null}

        {!loading && error ? (
          <RequestSurface error={error} noun="trip" onRetry={() => setReloadKey((value) => value + 1)} state="error" />
        ) : null}

        {!loading && !error && overview && mapData ? (
          <>
            <section className={styles.tripWorkspace}>
              <div className={styles.tripMain}>
                <section className={styles.tripGuideStrip} aria-label="Trip status">
                  {/* On a phone during the trip, the Next up card at the top says this. */}
                  <article className={isCurrent && nextFullItem ? tripMode.wideOnly : ""}>
                    <span><CalendarDays aria-hidden="true" size={17} />Next</span>
                    <strong>{nextItem?.title || "No upcoming item"}</strong>
                    <small>{nextItem ? guideSummaryTime(nextItem) : "Add something with a date."}</small>
                  </article>
                  <article className={tightGapCount ? styles.guideWarning : ""}>
                    <span><AlertTriangle aria-hidden="true" size={17} />Connections</span>
                    <strong>{tightGapCount ? `${tightGapCount} tight gap${tightGapCount === 1 ? "" : "s"}` : `${freeTimeCount} free window${freeTimeCount === 1 ? "" : "s"}`}</strong>
                    <small>{tightGapCount ? overview.summary.tight_gap_warnings[0]?.text : "No tight connections."}</small>
                  </article>
                  <article className={missingDetailCount ? styles.guideWarning : ""}>
                    <span><ListChecks aria-hidden="true" size={17} />Details</span>
                    <strong>{missingDetailCount ? `${missingDetailCount} missing detail${missingDetailCount === 1 ? "" : "s"}` : "Nothing missing"}</strong>
                    <small>{ticketReadyCount} with a ticket or reference.</small>
                  </article>
                </section>

                <div className={styles.realTimeline}>
                  <div className={styles.sectionHeading}>
                    <div><h2>Plan</h2></div>
                    <Badge tone="info">{overview.items.length} item{overview.items.length === 1 ? "" : "s"}</Badge>
                  </div>
                  {overview.items.length ? (
                    <div className={styles.realTimelineItems}>
                      {nowPlacement?.kind === "before" ? <NowMarker label={nowLabel} /> : null}
                      {earlierDayCount ? (
                        <button
                          aria-expanded={showEarlierDays}
                          className={`${tripMode.earlierToggle} ${tripMode.phoneOnly}`}
                          onClick={() => setShowEarlierDays((value) => !value)}
                          type="button"
                        >
                          <ChevronDown aria-hidden="true" size={16} style={showEarlierDays ? { transform: "rotate(180deg)" } : undefined} />
                          {showEarlierDays ? "Hide earlier days" : `Show ${earlierDayCount} earlier day${earlierDayCount === 1 ? "" : "s"}`}
                        </button>
                      ) : null}
                      {timelineGroups.map((group) => (
                        <section
                          className={`${styles.timelineDayGroup} ${isCurrent && !showEarlierDays && group.key !== "flexible" && group.key < todayKey ? tripMode.earlierDay : ""}`}
                          key={group.key}
                        >
                          <div className={styles.timelineDayHeading}>
                            <CalendarDays aria-hidden="true" size={15} />
                            <strong>{group.label}</strong>
                            {/* Adds straight to this day: the form starts on its date. */}
                            {canEdit && group.key !== "flexible" ? (
                              <Link
                                aria-label={`Add an item on ${group.label}`}
                                className={addStyles.dayAdd}
                                href={`/trips/${tripId}/timeline/new?date=${group.key}`}
                                title="Add on this day"
                              >
                                <Plus aria-hidden="true" size={14} />
                              </Link>
                            ) : null}
                          </div>
                          {group.entries.map((entry) => {
                            const item = entry.kind === "travel_leg" && entry.primary.status === "completed" && entry.secondary?.status !== "completed"
                              ? entry.secondary ?? entry.primary
                              : entry.primary;
                            // A travel leg is two occurrences, so its rows are both sets in
                            // order: the departure contributes "Be there" and "Departs", the
                            // arrival "Lands". It used to bypass this entirely and hardcode two
                            // boxes with a different time formatter.
                            // Each occurrence is read in its own zone: a leg's two ends can be
                            // hours apart in local terms, and showing both in the viewer's zone
                            // is what made a flight look longer than it is.
                            const actionRows = entry.kind === "travel_leg"
                              ? [
                                ...buildTimelineActionRows(entry.primary, zonedTimeFormatter(entry.primary)),
                                ...(entry.secondary
                                  ? buildTimelineActionRows(entry.secondary, zonedTimeFormatter(entry.secondary))
                                  : []),
                              ]
                              : buildTimelineActionRows(item, zonedTimeFormatter(item));
                            const primaryAction = actionRows[0] ?? null;
                            const { segments, consumedFirst } = buildTimelineSegments(actionRows);
                            // Row 0 is shown in the gutter, so the detail drops it — unless a span
                            // has taken it, in which case the span owns both ends.
                            const detailSegments = consumedFirst ? segments : segments.slice(1);
                            const subtitle = timelineSubtitle(entry, item, placeName);
                            const missing = missingDetailsForEntry(entry);
                            const gap = entry.gapSource.gap_after;
                            const freeCopy = gap?.label === "free_time" ? freeGapCopy(entry.gapSource, gap.minutes) : null;
                            const duration = entry.kind === "travel_leg" ? travelDuration(entry.primary, entry.secondary) : null;
                            return (
                              <div className={styles.realTimelineEntry} key={entry.key}>
                                <article className={styles.realTimelineRow}>
                                  {/* The gutter carries row 0, which is usually the deadline, so
                                      it takes the same role styling as the list below rather than
                                      leaving the rulebook half-expressed. */}
                                  <time
                                    data-role={primaryAction
                                      ? primaryAction.tone === "warning" ? "deadline"
                                        : primaryAction.tone === "accent" ? "start" : "end"
                                      : undefined}
                                  >
                                    <strong>{primaryAction?.value || timelineTime(item)}</strong>
                                    {consumedFirst ? null : <span>{primaryAction?.label || timelineDate(item)}</span>}
                                  </time>
                                  <span className={styles.dayDot} />
                                  <div className={styles.realTimelineCard}>
                                    <TravelIcon type={item.type} />
                                    {/* Only what names the item sits beside the icon. */}
                                    <div className={styles.realTimelineCopy} data-single-line={subtitle ? undefined : "true"}>
                                      <strong>{entry.kind === "travel_leg" ? timelineItemTitle(entry.primary) : timelineItemTitle(item)}</strong>
                                      {subtitle ? (
                                        subtitle.kind === "route" ? (
                                          <span className={styles.timelineRoute}>
                                            <span>{subtitle.origin}</span>
                                            <MoveRight aria-hidden="true" size={13} />
                                            {/* The arrow is decoration; the route still has to read aloud. */}
                                            <span className={styles.srOnly}>to</span>
                                            <span>{subtitle.destination}</span>
                                          </span>
                                        ) : <span>{subtitle.text}</span>
                                      ) : null}
                                    </div>
                                    {detailSegments.length > 0 || duration || missing.length > 0 ? (
                                      <div className={styles.realTimelineDetail}>
                                        <TimelineTimes segments={detailSegments} />
                                        {duration ? <small className={styles.timelineDuration}>{duration}</small> : null}
                                        <MissingDetailsIndicator missing={missing} />
                                      </div>
                                    ) : null}
                                    <div className={styles.realTimelineActions}>
                                      <LinkButton compact href={`/trips/${tripId}/timeline/${item.id}`} icon={ArrowRight} title="Details" variant="tertiary">Details</LinkButton>
                                      {item.primary_ticket_url ? (
                                        <LinkButton compact href={item.primary_ticket_url} icon={Ticket} rel="noreferrer" target="_blank" title="Ticket" variant="secondary">Ticket</LinkButton>
                                      ) : item.primary_ticket_attachment ? (
                                        <LinkButton compact href={`/api/proxy/attachments/${item.primary_ticket_attachment.id}/download/`} icon={Ticket} target="_blank" title="Ticket" variant="secondary">Ticket</LinkButton>
                                      ) : null}
                                      <MapAction compact source={item} />
                                    </div>
                                  </div>
                                </article>
                                {nowPlacement?.kind === "after" && nowPlacement.entryKey === entry.key ? (
                                  <NowMarker label={nowLabel} />
                                ) : null}
                                {gap ? (
                                  <div
                                    className={`${styles.timelineGap} ${gap.label === "tight" ? styles.timelineGapTight : gap.label === "overlap" ? styles.timelineGapOverlap : ""} ${nowPlacement?.kind === "gap" && nowPlacement.entryKey === entry.key ? styles.timelineGapNow : ""}`}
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
                                    {/* The empty span keeps the desktop grid's time column. */}
                                    <span className={styles.timelineGapDuration}>{freeCopy ? freeCopy.duration : gapDurationLabel(gap.minutes)}</span>
                                    <span className={styles.timelineGapNote}>
                                      {freeCopy ? (
                                        freeCopy.note
                                      ) : gap.label === "tight" ? (
                                        <><b>Tight.</b> Little room to connect.</>
                                      ) : (
                                        <><b>Overlaps</b> the next item.</>
                                      )}
                                    </span>
                                    {canEdit ? (
                                      <LinkButton
                                        compact
                                        href={gapActionHref(tripId, entry.gapSource, overview.items)}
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
                    <div><h2>Destinations</h2><p>The cities this trip shows on the globe.</p></div>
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
                    <div><h2>Saved places</h2><p>Pick from these when you add to the plan.</p></div>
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
                      return (
                      <article key={tripPlace.id}>
                        <PlaceIcon category={tripPlace.category} />
                        <div className={styles.savedPlaceBody}>
                          <strong>{tripPlace.label || tripPlace.place.name}</strong>
                          <span>
                            <span className={styles.savedPlaceCategoryChip}>{tripPlace.category}</span>
                            {tripPlace.place.effective_address || tripPlace.place.effective_locality_name || "Address not set"}
                          </span>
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
                    <div><h2>Add destination</h2><p>Choose a broad city or region for this trip.</p></div>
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
                            <SelectInput
                              ariaLabel="Saved place"
                              options={savedDestinationOptions}
                              placeholder="Choose a located place"
                              value={destinationPlaceId}
                              onValueChange={selectDestinationPlace}
                            />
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
              <div aria-label={`Edit ${editingPlace.label || editingPlace.place.name}`} aria-modal="true" className={styles.v2ModalOverlay} role="dialog">
                <form className={`${styles.v2Modal} ${styles.placeEditModal}`} onSubmit={savePlaceEdit}>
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
                    <SelectInput
                      ariaLabel="Category"
                      options={categoryOptions}
                      value={editPlaceCategory}
                      onValueChange={(value) => setEditPlaceCategory(value as TripPlaceCategory)}
                    />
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
