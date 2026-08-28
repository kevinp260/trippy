import type {
  GlobeTrip,
  LegacyMapLocation,
  TimelineItem,
  Trip,
  TripMapDataResponse,
  TripPlace,
  TripPlaceCategory,
} from "../../types";
import type { MapDestination, MapTrip } from "./maps/map-data";

const dateFormatter = new Intl.DateTimeFormat("en", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const timeFormatter = new Intl.DateTimeFormat("en", {
  hour: "2-digit",
  minute: "2-digit",
});

const shortDateFormatter = new Intl.DateTimeFormat("en", {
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

export function tripStatus(trip: Trip) {
  const today = new Date().toISOString().slice(0, 10);
  if (!trip.start_date && !trip.end_date) return "Draft";
  if (trip.start_date && trip.start_date > today) return "Upcoming";
  if (trip.end_date && trip.end_date < today) return "Completed";
  return "Current";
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

export function tripDateRange(trip: Trip) {
  if (!trip.start_date && !trip.end_date) return "Open dates";
  if (trip.start_date && trip.end_date) {
    return `${dateFormatter.format(new Date(`${trip.start_date}T12:00:00`))} – ${dateFormatter.format(new Date(`${trip.end_date}T12:00:00`))}`;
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

export function timelineLocation(item: TimelineItem) {
  return item.location_name || item.destination_name || item.origin_name || item.address || "Location not set";
}

export function globeTripsToMapTrips(trips: readonly GlobeTrip[]): MapTrip[] {
  return trips
    .map((trip) => ({
      id: trip.id,
      title: trip.title,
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
  return labels.length ? labels.join(" · ") : trip.main_location || "Destinations not set";
}
