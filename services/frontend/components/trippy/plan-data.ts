/**
 * How a trip's items become the rows of its plan: which belong together, what
 * each row says about time and place, and how the rows fall into days.
 */
import type { SheetParams } from "../../lib/sheet-url";
import type { TimelineItem } from "../../types";
import { DISPLAY_LOCALE, zoneAbbreviation } from "../../lib/formatters";
import type { TimelineActionRow } from "../../lib/timeline-action-language";
import { formatDayHeading, localDateKey, missingDetailKeys, timelineAnchor, timelineLocation } from "./data";
import { isTight } from "./tight-gap";

export type TimelineDisplayEntry = {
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

export function buildTimelineEntries(source: TimelineItem[]) {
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

/** The day an entry is on, read where it happens. Null while it has none. */
function entryDay(entry: TimelineDisplayEntry) {
  const item = entry.kind === "travel_leg" && entry.primary.status === "completed" && entry.secondary?.status !== "completed"
    ? entry.secondary ?? entry.primary
    : entry.primary;
  return itemDay(item);
}

function itemDay(item: TimelineItem) {
  const value = timelineAnchor(item) || item.display_anchor_at;
  return value ? calendarDay(value, item.timezone) : null;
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
export function timelineSubtitle(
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
  return single && single !== "Location not set" ? { kind: "place", text: single } : null;
}

export function missingDetailsForEntry(entry: TimelineDisplayEntry) {
  return Array.from(new Set(entry.secondary
    ? [...missingDetailKeys(entry.primary), ...missingDetailKeys(entry.secondary)]
    : missingDetailKeys(entry.primary)));
}

/** How long a leg takes. */
export function travelDuration(departure: TimelineItem, arrival: TimelineItem | undefined) {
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
export function zonedTimeFormatter(item: TimelineItem) {
  const formatter = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
    hour: "numeric",
    minute: "2-digit",
    timeZone: item.timezone || undefined,
  });
  return (value: string) => formatter.format(new Date(value));
}

export function gapDurationLabel(minutes: number) {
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
  // Kept together: "2h" on one line and "45m" on the next reads as two things.
  return parts.length ? parts.join("\u00a0") : `${remaining}m`;
}

export function timelineItemTitle(item: TimelineItem) {
  return item.title_override || (item.occurrence_kind === "legacy" ? item.title : item.display_title);
}

/**
 * What fills a gap: Add, on the kind it calls for, with the two items either
 * side of it (see `buildQuickAddPreset`). `items` is the list the backend
 * measured the gap over, so the next one is the gap's end.
 */
export function gapSheet(item: TimelineItem, items: readonly TimelineItem[]): SheetParams {
  const index = items.findIndex((candidate) => candidate.id === item.id);
  const free = item.gap_after?.label === "free_time";
  // Free time could be anything, so it starts on the line that takes anything.
  return { open: "add", kind: free ? undefined : "transport", after: item.id, before: index >= 0 ? items[index + 1]?.id : undefined };
}

/** The calendar date an instant falls on, in a given zone, as `YYYY-MM-DD`. */
export function calendarDay(value: string, timeZone?: string | null) {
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
export function buildTimelineSegments(rows: TimelineActionRow[]) {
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
export function timesText(segments: TimelineSegment[], firstShown: boolean) {
  return segments.map((segment, index) => {
    if (segment.kind === "moment") return `${segment.row.label} ${segment.row.value}`;
    const zones = spanZoneLabels(segment.from, segment.to);
    const to = endText(segment.to, zones?.to ?? null, dayOffset(segment.from, segment.to));
    return firstShown && index === 0 ? to : `${endText(segment.from, zones?.from ?? null)}, ${to.charAt(0).toLowerCase()}${to.slice(1)}`;
  });
}

function startMs(item: TimelineItem) {
  const value = item.start_at || item.be_there_at;
  return value ? new Date(value).getTime() : null;
}

/** One day of the plan. `entries` is empty on a day nothing is planned. */
export type PlanDayGroup = {
  key: string;
  label: string;
  entries: TimelineDisplayEntry[];
};

function addDays(key: string, count: number) {
  const date = new Date(`${key}T12:00:00`);
  date.setDate(date.getDate() + count);
  return localDateKey(date);
}

// A trip entered with a wrong year should not draw a thousand empty days.
const LONGEST_FILLED_TRIP = 120;

/**
 * Every day of the trip in order, planned or not, and whatever has no day.
 *
 * The trip's own dates fill in the empty days; an item outside them still gets
 * its day, because the plan is right and the dates may be behind.
 */
export function planDays(items: TimelineItem[], start: string | null, end: string | null) {
  const byDay = new Map<string, TimelineDisplayEntry[]>();
  const undated: TimelineDisplayEntry[] = [];
  for (const entry of buildTimelineEntries(items)) {
    const key = entryDay(entry);
    if (!key) {
      undated.push(entry);
      continue;
    }
    byDay.set(key, [...(byDay.get(key) ?? []), entry]);
  }
  if (start && end && start <= end) {
    for (let key = start, count = 0; key <= end && count < LONGEST_FILLED_TRIP; key = addDays(key, 1), count += 1) {
      if (!byDay.has(key)) byDay.set(key, []);
    }
  }
  const days: PlanDayGroup[] = [...byDay.keys()].sort().map((key) => ({
    key,
    label: formatDayHeading(key),
    entries: byDay.get(key) ?? [],
  }));
  return { days, undated };
}

/**
 * Where each night is slept, by the day it starts on.
 *
 * A stay is two moments of one plan. The nights are the days from its check-in
 * up to, and not including, its check-out.
 */
export function planNights(items: TimelineItem[]) {
  const nights = new Map<string, TimelineItem>();
  for (const checkIn of items) {
    if (checkIn.type !== "hotel" || checkIn.occurrence_kind !== "check_in" || checkIn.status === "cancelled") continue;
    const checkOut = checkIn.plan ? items.find((item) => item.plan === checkIn.plan && item.occurrence_kind === "check_out") : undefined;
    const last = checkOut ? itemDay(checkOut) : null;
    let key = itemDay(checkIn);
    if (!key) continue;
    for (let count = 0; count < LONGEST_FILLED_TRIP && (last ? key < last : count === 0); count += 1) {
      nights.set(key, checkIn);
      key = addDays(key, 1);
    }
  }
  return nights;
}

/**
 * The gap after an entry, when it is worth a line.
 *
 * An overlap always is, and a short one when there is a way to go in it. Free
 * time is only drawn inside a day: from one day to the next there is a night,
 * and the days themselves show it. `items` is the list the server measured the
 * gap over, so the next one in it is the gap's end.
 */
export function gapWorthShowing(entry: TimelineDisplayEntry, items: readonly TimelineItem[]) {
  const gap = entry.gapSource.gap_after;
  if (!gap) return null;
  if (gap.label === "tight") {
    const next = items[items.findIndex((item) => item.id === entry.gapSource.id) + 1];
    return next && !isTight(entry.gapSource, next) ? null : gap;
  }
  if (gap.label !== "free_time") return gap;
  const end = entry.gapSource.end_at || entry.gapSource.start_at || entry.gapSource.be_there_at;
  if (!end) return null;
  const until = new Date(new Date(end).getTime() + gap.minutes * 60000).toISOString();
  const zone = entry.gapSource.timezone;
  return calendarDay(end, zone) === calendarDay(until, zone) ? gap : null;
}

/**
 * How many of a day's entries have begun: the present sits after that many.
 * Entries without a time do not count and never hold it back.
 */
export function entriesBegun(entries: TimelineDisplayEntry[], now: number) {
  let begun = 0;
  entries.forEach((entry, index) => {
    const start = startMs(entry.primary);
    if (start !== null && start <= now) begun = index + 1;
  });
  return begun;
}

/** When the gap after an entry ends, or null without a time to count from. */
export function gapEndsAt(entry: TimelineDisplayEntry) {
  const end = entry.gapSource.end_at || entry.gapSource.start_at;
  return end ? new Date(end).getTime() + Math.max(entry.gapSource.gap_after?.minutes ?? 0, 0) * 60000 : null;
}

/**
 * The next thing on the plan. The server's answer is from when the page
 * loaded, so once that moment has passed the page finds the one after it.
 */
export function nextOnPlan(items: TimelineItem[], serverId: string | null, now: number) {
  const ahead = (item: TimelineItem) => {
    const anchor = timelineAnchor(item);
    return anchor !== null && new Date(anchor).getTime() > now && item.status !== "cancelled" && item.status !== "completed";
  };
  const known = items.find((item) => item.id === serverId);
  if (!known || ahead(known)) return known ?? null;
  return items.filter(ahead).sort((a, b) => Date.parse(timelineAnchor(a) as string) - Date.parse(timelineAnchor(b) as string))[0] ?? null;
}

/**
 * Runs of three or more empty days read as one line, so a loosely planned
 * fortnight is not a column of blanks.
 */
export type PlanStretch = { kind: "day"; day: PlanDayGroup } | { kind: "empty"; days: PlanDayGroup[] };

const stretchFormatter = new Intl.DateTimeFormat(DISPLAY_LOCALE, { day: "numeric", month: "long" });

/** "6 – 13 April": the days a stretch covers. */
export function stretchLabel(days: PlanDayGroup[]) {
  const at = (day: PlanDayGroup) => new Date(`${day.key}T12:00:00`);
  return stretchFormatter.formatRange(at(days[0]), at(days[days.length - 1]));
}

export function planStretches(days: PlanDayGroup[], keep: string | null) {
  const stretches: PlanStretch[] = [];
  let run: PlanDayGroup[] = [];
  const flush = () => {
    if (run.length >= 3) stretches.push({ kind: "empty", days: run });
    else run.forEach((day) => stretches.push({ kind: "day", day }));
    run = [];
  };
  for (const day of days) {
    if (!day.entries.length && day.key !== keep) {
      run.push(day);
      continue;
    }
    flush();
    stretches.push({ kind: "day", day });
  }
  flush();
  return stretches;
}

/**
 * The city each day is spent in: where you sleep, else where you arrive, else
 * where you were the day before. Empty for a day nothing is known about yet.
 */
export function dayCities(
  days: PlanDayGroup[],
  nights: Map<string, TimelineItem>,
  localityOf: (placeId: string | null) => string | null,
) {
  const cities = new Map<string, string>();
  let last: string | null = null;
  days.forEach((day, index) => {
    const stay = nights.get(day.key);
    const slept = stay ? localityOf(stay.place) : null;
    const arrival = index === days.length - 1 ? null : [...day.entries].reverse().find((entry) => entry.kind === "travel_leg")?.secondary;
    const city: string | null = slept ?? (stay || !arrival ? null : localityOf(arrival.place)) ?? last;
    if (city) cities.set(day.key, city);
    last = city;
  });
  return cities;
}
