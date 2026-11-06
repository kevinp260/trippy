/**
 * Memories by day, and the place a photo was probably taken.
 *
 * Days are the trip's days: a capture moment is placed on the calendar in the
 * trip's time zone, so a photo at 00:30 in Rome belongs to the Rome evening it
 * ended, not to the previous day in the uploader's browser.
 *
 * The place is only ever suggested, from the timeline the person already
 * wrote, and they confirm it once per day
 * (docs/decisions/0026-memories-dates-places-no-location.md).
 */

import { DISPLAY_LOCALE } from "../../lib/formatters";
import type { TimelineItem, Trip } from "../../types";
import { daysUntil, formatDayHeading } from "./data";

/** How long an item with no end is taken to last, for suggesting its place. */
const OPEN_ITEM_SPAN_MS = 2 * 60 * 60 * 1000;

const dayKeyFormatters = new Map<string, Intl.DateTimeFormat>();
const timeFormatters = new Map<string, Intl.DateTimeFormat>();

function cached(map: Map<string, Intl.DateTimeFormat>, timeZone: string, make: () => Intl.DateTimeFormat) {
  let formatter = map.get(timeZone);
  if (!formatter) {
    formatter = make();
    map.set(timeZone, formatter);
  }
  return formatter;
}

/** `YYYY-MM-DD` of an instant on the trip's calendar. */
export function tripDayKey(instant: string, timeZone: string) {
  // en-CA formats dates as YYYY-MM-DD.
  return cached(dayKeyFormatters, timeZone, () => new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  })).format(new Date(instant));
}

/** The time of an instant on the trip's clock, e.g. "14:32". */
export function tripTime(instant: string, timeZone: string) {
  return cached(timeFormatters, timeZone, () => new Intl.DateTimeFormat(DISPLAY_LOCALE, {
    timeZone, hour: "2-digit", minute: "2-digit",
  })).format(new Date(instant));
}

/** "Day 2 · Friday 6 November", or just the date outside the trip's dates. */
export function memoryDayLabel(dayKey: string, trip: Pick<Trip, "start_date" | "end_date">) {
  const heading = formatDayHeading(dayKey);
  if (!trip.start_date) return heading;
  const number = daysUntil(dayKey, trip.start_date) + 1;
  const last = trip.end_date ? daysUntil(trip.end_date, trip.start_date) + 1 : number;
  return number >= 1 && number <= last ? `Day ${number} · ${heading}` : heading;
}

/** The saved place an item stands for: its own, else the end it happens at. */
function itemPlace(item: TimelineItem) {
  if (item.place) return item.place;
  if (item.occurrence_kind === "arrival") return item.destination_place ?? item.origin_place;
  return item.origin_place ?? item.destination_place;
}

/**
 * The place of the timeline item running at `instant`, if there is one.
 *
 * Running means between its start and its end; an item without an end is
 * taken to last two hours. Of several, the one that started last wins: you
 * are at the museum, not still at the hotel you checked into that morning.
 * Only places saved to the trip qualify, because a memory can only be tagged
 * with one of those.
 */
export function suggestPlace(instant: string, items: readonly TimelineItem[], tripPlaceIds: ReadonlySet<string>) {
  const moment = new Date(instant).getTime();
  let best: { start: number; place: string } | null = null;
  for (const item of items) {
    const place = itemPlace(item);
    const startValue = item.be_there_at || item.start_at;
    if (!place || !tripPlaceIds.has(place) || !startValue) continue;
    const start = new Date(startValue).getTime();
    const end = item.end_at ? new Date(item.end_at).getTime() : start + OPEN_ITEM_SPAN_MS;
    if (moment < start || moment > end) continue;
    if (!best || start > best.start) best = { start, place };
  }
  return best?.place ?? null;
}

export type MemoryDay<T> = {
  /** `YYYY-MM-DD` on the trip's calendar, or null for "No date". */
  key: string | null;
  items: T[];
};

/**
 * Items grouped by trip day, days in trip order and each day in time order,
 * with anything undated last. The trip reads as it happened.
 */
export function groupByDay<T>(items: readonly T[], instantOf: (item: T) => string | null, timeZone: string) {
  const days = new Map<string, T[]>();
  const undated: T[] = [];
  for (const item of items) {
    const instant = instantOf(item);
    if (!instant) {
      undated.push(item);
      continue;
    }
    const key = tripDayKey(instant, timeZone);
    days.set(key, [...(days.get(key) ?? []), item]);
  }
  const grouped: MemoryDay<T>[] = [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, dayItems]) => ({
      key,
      items: [...dayItems].sort((a, b) => (instantOf(a) ?? "").localeCompare(instantOf(b) ?? "")),
    }));
  if (undated.length) grouped.push({ key: null, items: undated });
  return grouped;
}

/** "Vatican Museums (3), Hotel Campo de' Fiori" — places in order of how many. */
export function placeSummary(placeIds: readonly string[], nameOf: (id: string) => string) {
  const counts = new Map<string, number>();
  placeIds.forEach((id) => counts.set(id, (counts.get(id) ?? 0) + 1));
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id, count]) => (count > 1 ? `${nameOf(id)} (${count})` : nameOf(id)))
    .join(", ");
}
