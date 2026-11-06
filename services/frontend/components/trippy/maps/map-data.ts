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
  destinations: readonly MapDestination[];
};

export const mapTrips: readonly MapTrip[] = [
  {
    id: "spain-escape",
    title: "Spain Escape",
    destinations: [
      { id: "madrid", tripId: "spain-escape", name: "Madrid", country: "Spain", address: "Madrid, Spain", kind: "city", coordinates: [-3.7038, 40.4168] },
      { id: "valencia", tripId: "spain-escape", name: "Valencia", country: "Spain", address: "Valencia, Spain", kind: "city", coordinates: [-0.3763, 39.4699] },
      { id: "barcelona", tripId: "spain-escape", name: "Barcelona", country: "Spain", address: "Barcelona, Spain", kind: "city", coordinates: [2.1734, 41.3851] },
    ],
  },
  {
    id: "iceland-road-trip",
    title: "Iceland Road Trip",
    destinations: [
      { id: "reykjavik", tripId: "iceland-road-trip", name: "Reykjavik", country: "Iceland", address: "Reykjavik, Iceland", kind: "city", coordinates: [-21.9426, 64.1466] },
      { id: "vik", tripId: "iceland-road-trip", name: "Vik", country: "Iceland", address: "Vik, Iceland", kind: "city", coordinates: [-19.006, 63.4186] },
      { id: "hofn", tripId: "iceland-road-trip", name: "Hofn", country: "Iceland", address: "Hofn, Iceland", kind: "city", coordinates: [-15.2082, 64.2497] },
    ],
  },
  {
    id: "lisbon-weekend",
    title: "Lisbon Weekend",
    destinations: [
      { id: "lisbon", tripId: "lisbon-weekend", name: "Lisbon", country: "Portugal", address: "Lisbon, Portugal", kind: "city", coordinates: [-9.1393, 38.7223] },
    ],
  },
  {
    id: "japan-spring",
    title: "Japan Spring",
    destinations: [
      { id: "tokyo", tripId: "japan-spring", name: "Tokyo", country: "Japan", address: "Tokyo, Japan", kind: "city", coordinates: [139.6917, 35.6895] },
      { id: "kyoto", tripId: "japan-spring", name: "Kyoto", country: "Japan", address: "Kyoto, Japan", kind: "city", coordinates: [135.7681, 35.0116] },
      { id: "osaka", tripId: "japan-spring", name: "Osaka", country: "Japan", address: "Osaka, Japan", kind: "city", coordinates: [135.5023, 34.6937] },
    ],
  },
] as const;

export const tripMapPlaces: Record<string, readonly MapDestination[]> = {
  "spain-escape": [
    { id: "madrid-airport", tripId: "spain-escape", name: "Madrid-Barajas Airport", country: "Spain", address: "Av de la Hispanidad, Madrid", kind: "airport", coordinates: [-3.5676, 40.4983] },
    { id: "atocha", tripId: "spain-escape", name: "Madrid Atocha", country: "Spain", address: "Plaza del Emperador Carlos V", kind: "station", coordinates: [-3.6921, 40.4066] },
    { id: "hotel-riu", tripId: "spain-escape", name: "Hotel Riu Plaza Espana", country: "Spain", address: "Gran Via, 84, Madrid", kind: "hotel", coordinates: [-3.7118, 40.423] },
    { id: "wizink", tripId: "spain-escape", name: "WiZink Center", country: "Spain", address: "Av. de Felipe II, Madrid", kind: "venue", coordinates: [-3.6718, 40.4239] },
  ],
};

const emptyMapTrip: MapTrip = { id: "", title: "Trip", destinations: [] };

export function getMapTrip(tripId: string, trips: readonly MapTrip[] = mapTrips) {
  return trips.find((trip) => trip.id === tripId) ?? trips[0] ?? emptyMapTrip;
}

export function getMapDestination(destinationId: string, trips: readonly MapTrip[] = mapTrips) {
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
