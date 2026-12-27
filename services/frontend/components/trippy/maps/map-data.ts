export type MapCoordinate = readonly [longitude: number, latitude: number];

export type MapDestination = {
  id: string;
  tripId: string;
  name: string;
  country: string;
  address: string;
  kind: "city" | "airport" | "station" | "hotel" | "venue" | "restaurant" | "activity" | "other";
  coordinates: MapCoordinate | null;
};

export type MapTrip = {
  id: string;
  title: string;
  /** The trip under way: its places are the orange ones. */
  here?: boolean;
  destinations: readonly MapDestination[];
};

const emptyMapTrip: MapTrip = { id: "", title: "Trip", destinations: [] };

export function getMapTrip(tripId: string, trips: readonly MapTrip[]) {
  return trips.find((trip) => trip.id === tripId) ?? trips[0] ?? emptyMapTrip;
}

export function getMapDestination(destinationId: string, trips: readonly MapTrip[]) {
  return trips.flatMap((trip) => trip.destinations).find((destination) => destination.id === destinationId);
}

/** Directions from wherever the reader is to a coordinate, in the same maps app. */
export function buildExternalDirectionsUrl(baseUrl: string | undefined, coordinates: MapCoordinate) {
  if (!baseUrl) return null;
  try {
    const url = new URL(`${baseUrl.replace(/\/$/, "")}/dir/`);
    url.searchParams.set("api", "1");
    url.searchParams.set("destination", `${coordinates[1]},${coordinates[0]}`);
    return url.toString();
  } catch {
    return null;
  }
}

export function buildExternalMapUrl(baseUrl: string | undefined, destination: MapDestination) {
  if (!baseUrl) return null;

  try {
    const url = new URL(baseUrl);
    url.searchParams.set("api", "1");
    const query = destination.coordinates
      ? `${destination.coordinates[1]},${destination.coordinates[0]}`
      : destination.address || destination.name;
    url.searchParams.set("query", query);
    return url.toString();
  } catch {
    return null;
  }
}
