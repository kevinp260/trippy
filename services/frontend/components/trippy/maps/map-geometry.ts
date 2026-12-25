import type { Feature, FeatureCollection, LineString, Point } from "geojson";

import type { MapCoordinate, MapTrip } from "./map-data";

const toRadians = (value: number) => value * Math.PI / 180;
const toDegrees = (value: number) => value * 180 / Math.PI;

function greatCircleCoordinates(start: MapCoordinate, end: MapCoordinate, steps = 48): number[][] {
  const startLat = toRadians(start[1]);
  const startLng = toRadians(start[0]);
  const endLat = toRadians(end[1]);
  const endLng = toRadians(end[0]);
  const startVector = [Math.cos(startLat) * Math.cos(startLng), Math.cos(startLat) * Math.sin(startLng), Math.sin(startLat)];
  const endVector = [Math.cos(endLat) * Math.cos(endLng), Math.cos(endLat) * Math.sin(endLng), Math.sin(endLat)];
  const dot = Math.min(1, Math.max(-1, startVector.reduce((sum, value, index) => sum + value * endVector[index], 0)));
  const omega = Math.acos(dot);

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
