import type {
  GlobeTrip,
  LegacyMapLocation,
  TimelineItem,
  Trip,
  TripMapDataResponse,
  TripPlace,
  TripPlaceCategory,
} from "../../types";
import { DISPLAY_LOCALE } from "../../lib/formatters";
import type { MissingDetail, TimeState } from "../kit";
import type { MapDestination, MapTrip } from "./maps/map-data";

const dateFormatter = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const timeFormatter = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
  hour: "2-digit",
  minute: "2-digit",
});

const shortDateFormatter = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
  day: "numeric",
  month: "short",
});

function coordinate(longitude: string | null, latitude: string | null) {
  if (longitude === null || latitude === null) return null;
  const parsed = [Number(longitude), Number(latitude)] as const;
  if (!parsed.every(Number.isFinite)) return null;
  if (parsed[0] < -180 || parsed[0] > 180 || parsed[1] < -90 || parsed[1] > 90) return null;
  return parsed;
}

/**
 * Today's calendar date where the reader is, as `YYYY-MM-DD`.
 *
 * Not `toISOString()`, which answers in UTC: in Tirana between midnight and
 * 01:00 that is still yesterday, so a trip starting today read as Upcoming.
 */
export function localDateKey(date: Date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

/** Whole days from today (local) to a `YYYY-MM-DD` date; negative if past. */
export function daysUntil(dateKey: string, today: string = localDateKey()) {
  // Noon on both sides keeps a daylight-saving change from rounding a day away.
  const target = new Date(`${dateKey}T12:00:00`).getTime();
  const start = new Date(`${today}T12:00:00`).getTime();
  return Math.round((target - start) / 86_400_000);
}

export function tripStatus(trip: Trip, today: string = localDateKey()) {
  if (!trip.start_date && !trip.end_date) return "Draft";
  if (trip.start_date && trip.start_date > today) return "Upcoming";
  if (trip.end_date && trip.end_date < today) return "Completed";
  // A trip with only a start date is a day, not an open-ended stay: without
  // this it stayed Current forever after it started.
  if (!trip.end_date && trip.start_date && trip.start_date < today) return "Completed";
  return "Current";
}

/** A `YYYY-MM-DD` date as a readable day, e.g. "Tuesday 3 November". */
export function formatDayHeading(dateKey: string, options: { year?: boolean } = {}) {
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(options.year ? { year: "numeric" } : {}),
  }).format(new Date(`${dateKey}T12:00:00`));
}

/**
 * The trip the app opens when a page needs "the" trip rather than a chosen one:
 * the trip-scoped nav entries, and Today. Current beats upcoming beats the most
 * recent, matching the order the globe endpoint returns.
 */
export function chooseCurrentTrip(trips: readonly GlobeTrip[]) {
  return trips.find((trip) => tripStatus(trip) === "Current")
    ?? trips.find((trip) => tripStatus(trip) === "Upcoming")
    ?? trips[0]
    ?? null;
}

/**
 * The trips kept on the device for offline use: the one in progress, if any,
 * and the next to start. Empty when neither exists.
 */
export function offlineTrips(trips: readonly GlobeTrip[]) {
  const current = trips.find((trip) => tripStatus(trip) === "Current");
  const next = trips.find((trip) => tripStatus(trip) === "Upcoming");
  return [current, next].filter((trip): trip is GlobeTrip => Boolean(trip));
}

/**
 * The dashboard request Today makes for a trip. Shared with the offline sync,
 * which has to store the response under exactly this URL for Today to find it.
 * Before a trip starts, today has nothing on it, so it asks for the first day.
 */
export function todayDashboardPath(trip: Trip) {
  const query = new URLSearchParams({ timezone: trip.timezone });
  if (tripStatus(trip) === "Upcoming" && trip.start_date) {
    query.set("date", trip.start_date);
  }
  return `/trips/${trip.id}/dashboard/?${query.toString()}`;
}

export function tripDateRange(trip: Pick<Trip, "start_date" | "end_date">) {
  if (!trip.start_date && !trip.end_date) return "Open dates";
  if (trip.start_date && trip.end_date) {
    const start = new Date(`${trip.start_date}T12:00:00`);
    const end = new Date(`${trip.end_date}T12:00:00`);
    // "22–29 Dec 2026", in the reader's own order: the month and year are said
    // once when both ends share them. A range that runs backwards would throw.
    return start <= end
      ? dateFormatter.formatRange(start, end)
      : `${dateFormatter.format(start)} – ${dateFormatter.format(end)}`;
  }
  return dateFormatter.format(new Date(`${trip.start_date ?? trip.end_date}T12:00:00`));
}

export function timelineTime(item: TimelineItem) {
  const value = item.be_there_at || item.start_at || item.end_at;
  return value ? timeFormatter.format(new Date(value)) : "Open";
}

export function timelineDate(item: TimelineItem) {
  const value = item.be_there_at || item.start_at || item.end_at;
  return value ? shortDateFormatter.format(new Date(value)) : "Flexible";
}

/** The moment an item is anchored to: be there by, else start, else end. */
export function timelineAnchor(item: Pick<TimelineItem, "be_there_at" | "start_at" | "end_at">) {
  return item.be_there_at || item.start_at || item.end_at || null;
}

/**
 * What an item still lacks, by name, for the cue hints ("No time", "No place",
 * "No ticket"). The rules the trip page has always used: a stay's two moments
 * can sit in a window without a time, and a ticket or a reference both count.
 */
export function missingDetailKeys(item: TimelineItem): MissingDetail[] {
  const missing: MissingDetail[] = [];
  const stayWindowMoment = item.type === "hotel" && ["check_in", "check_out"].includes(item.occurrence_kind);
  const exactTimeRequired = ["flight", "train", "bus", "event", "activity", "restaurant", "transport"].includes(item.type);
  if (!timelineAnchor(item) && !stayWindowMoment && exactTimeRequired) missing.push("time");
  if (item.location_category !== "non_location" && timelineLocation(item) === "Location not set") missing.push("place");
  if (["flight", "train", "bus", "hotel"].includes(item.type) && !item.primary_ticket_url && !item.primary_ticket_attachment && !item.reference_code) {
    missing.push("ticket");
  }
  return missing;
}

/**
 * Where an item sits relative to `now`, for the time cue. `now` while it runs,
 * `next` for the one Next up shows, `past` once it has ended, else `later`.
 * An item without a time is always `later`: there is nothing to compare.
 */
export function timeStateFor(item: TimelineItem, now: number, nextId: string | null | undefined): TimeState {
  const start = item.start_at || item.be_there_at;
  const end = item.end_at || item.start_at || item.be_there_at;
  const startMs = start ? new Date(start).getTime() : null;
  const endMs = end ? new Date(end).getTime() : null;
  if (startMs !== null && endMs !== null && endMs > startMs && now >= startMs && now < endMs) return "now";
  if (item.id === nextId) return "next";
  if (endMs !== null && endMs < now) return "past";
  return "later";
}

export function timelineLocation(item: TimelineItem) {
  return item.location_name || item.destination_name || item.origin_name || item.address || "Location not set";
}

export function globeTripsToMapTrips(trips: readonly GlobeTrip[]): MapTrip[] {
  return trips
    .map((trip) => ({
      id: trip.id,
      title: trip.title,
      here: tripStatus(trip) === "Current",
      destinations: trip.destinations.flatMap<MapDestination>((destination) => {
        const coordinates = coordinate(
          destination.effective_longitude,
          destination.effective_latitude,
        );
        if (!coordinates) return [];
        return [{
          id: destination.id,
          tripId: trip.id,
          name: destination.label,
          country: destination.country_code || "",
          address: destination.place?.effective_address || destination.label,
          kind: "city",
          coordinates,
        }];
      }),
    }))
    .filter((trip) => trip.destinations.length > 0);
}

function normalizeKind(category: TripPlaceCategory): MapDestination["kind"] {
  return category;
}

function tripPlaceToMapPlace(tripId: string, tripPlace: TripPlace): MapDestination | null {
  const coordinates = coordinate(
    tripPlace.place.effective_longitude,
    tripPlace.place.effective_latitude,
  );
  return {
    id: tripPlace.place.id,
    tripId,
    name: tripPlace.label || tripPlace.place.name,
    country: "",
    address: tripPlace.place.effective_address || "Saved coordinates",
    kind: normalizeKind(tripPlace.category),
    coordinates,
  };
}

function legacyLocationToMapPlace(tripId: string, item: LegacyMapLocation): MapDestination | null {
  const coordinates = coordinate(item.longitude, item.latitude);
  const name = item.location_name || item.title;
  if (!name && !item.address) return null;
  return {
    id: `timeline-${item.id}`,
    tripId,
    name,
    country: "",
    address: item.address || name,
    kind: "other",
    coordinates,
  };
}

export function tripMapDataToPlaces(data: TripMapDataResponse): MapDestination[] {
  const structured = data.places.flatMap((place) => {
    const mapped = tripPlaceToMapPlace(data.trip.id, place);
    return mapped ? [mapped] : [];
  });
  const legacy = data.legacy_locations.flatMap((item) => {
    const mapped = legacyLocationToMapPlace(data.trip.id, item);
    return mapped ? [mapped] : [];
  });
  const identity = (place: MapDestination) => place.coordinates
    ? `coordinate:${place.coordinates[0]}:${place.coordinates[1]}`
    : `name:${place.name.trim().toLocaleLowerCase()}:${place.address.trim().toLocaleLowerCase()}`;
  const seen = new Set<string>();
  return [...structured, ...legacy].filter((place) => {
    const key = identity(place);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function globeTripFallback(trip: GlobeTrip): MapTrip {
  return {
    id: trip.id,
    title: trip.title,
    destinations: [{
      id: `unlocated-${trip.id}`,
      tripId: trip.id,
      name: trip.main_location || "Location details needed",
      country: "",
      address: trip.main_location || trip.title,
      kind: "city",
      coordinates: null,
    }],
  };
}

export function tripLocationSummary(trip: GlobeTrip) {
  const labels = trip.destinations.map((destination) => destination.label);
  return labels.length ? labels.join(", ") : trip.main_location || "No place yet";
}
