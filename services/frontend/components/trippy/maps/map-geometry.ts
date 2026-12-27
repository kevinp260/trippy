import type { Feature, FeatureCollection, LineString, Point } from "geojson";

import type { MapCoordinate, MapTrip } from "./map-data";

const toRadians = (value: number) => value * Math.PI / 180;
const toDegrees = (value: number) => value * 180 / Math.PI;

/** Within about 30 degrees of each other, so both are well in view at once. */
const NEARBY = Math.cos(toRadians(30));

function vector([longitude, latitude]: MapCoordinate) {
  const lat = toRadians(latitude);
  const lng = toRadians(longitude);
  return [Math.cos(lat) * Math.cos(lng), Math.cos(lat) * Math.sin(lng), Math.sin(lat)];
}

const dot = (a: readonly number[], b: readonly number[]) => Math.min(1, Math.max(-1, a.reduce((sum, value, index) => sum + value * b[index], 0)));

function greatCircleCoordinates(start: MapCoordinate, end: MapCoordinate, steps = 48): number[][] {
  const startVector = vector(start);
  const endVector = vector(end);
  const omega = Math.acos(dot(startVector, endVector));

  if (omega < 0.00001) return [Array.from(start), Array.from(end)];

  return Array.from({ length: steps + 1 }, (_, index) => {
    const fraction = index / steps;
    const denominator = Math.sin(omega);
    const startWeight = Math.sin((1 - fraction) * omega) / denominator;
    const endWeight = Math.sin(fraction * omega) / denominator;
    const vector = startVector.map((value, vectorIndex) => value * startWeight + endVector[vectorIndex] * endWeight);
    const longitude = Math.atan2(vector[1], vector[0]);
    const latitude = Math.atan2(vector[2], Math.hypot(vector[0], vector[1]));
    return [toDegrees(longitude), toDegrees(latitude)];
  });
}

/**
 * The point to turn a globe to: the middle of where most of these trips went.
 * One far trip does not pull it out to sea between two continents.
 */
export function facing(trips: readonly MapTrip[]): [longitude: number, latitude: number] | null {
  const places = trips.flatMap((trip) => trip.destinations.flatMap(({ coordinates }) => (coordinates ? [vector(coordinates)] : [])));
  if (!places.length) return null;
  const near = (from: number[]) => places.filter((place) => dot(from, place) > NEARBY);
  const crowd = places.map(near).reduce((most, group) => (group.length > most.length ? group : most));
  const [x, y, z] = [0, 1, 2].map((axis) => crowd.reduce((sum, place) => sum + place[axis], 0));
  return [toDegrees(Math.atan2(y, x)), toDegrees(Math.atan2(z, Math.hypot(x, y)))];
}

export function destinationFeatureCollection(
  trips: readonly MapTrip[],
  selectedTripId: string,
): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: trips.flatMap((trip) => trip.destinations.flatMap<Feature<Point>>((destination) => {
      if (!destination.coordinates) return [];
      return [{
        type: "Feature",
        id: destination.id,
        geometry: { type: "Point", coordinates: Array.from(destination.coordinates) },
        properties: {
          id: destination.id,
          tripId: destination.tripId,
          name: destination.name,
          active: destination.tripId === selectedTripId,
          here: Boolean(trip.here),
        },
      }];
    })),
  };
}

export function arcFeatureCollection(
  trips: readonly MapTrip[],
  selectedTripId: string,
): FeatureCollection<LineString> {
  const trip = trips.find((item) => item.id === selectedTripId);
  const destinations = trip?.destinations.filter(
    (destination): destination is typeof destination & { coordinates: MapCoordinate } => Boolean(destination.coordinates),
  ) ?? [];
  if (destinations.length < 2) return { type: "FeatureCollection", features: [] };

  return {
    type: "FeatureCollection",
    features: destinations.slice(0, -1).map<Feature<LineString>>((destination, index) => ({
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: greatCircleCoordinates(destination.coordinates, destinations[index + 1].coordinates),
      },
      properties: { tripId: selectedTripId },
    })),
  };
}
