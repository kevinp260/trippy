import type { TimelineItem } from "../../types";

const LINKED_TRAVEL_TYPES = new Set(["flight", "train", "bus"]);

function parseTimestamp(value: string | null) {
  if (!value) {
    return null;
  }

  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? null : timestamp;
}

function formatTravelDuration(minutes: number) {
  if (minutes < 60) {
    return `${minutes}m travel`;
  }

  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;

  if (!remainder) {
    return `${hours}h travel`;
  }

  return `${hours}h ${remainder}m travel`;
}

export function buildLinkedTravelPair(current: TimelineItem, next: TimelineItem) {
  if (
    !current.plan
    || current.plan !== next.plan
    || !LINKED_TRAVEL_TYPES.has(current.type)
    || current.type !== next.type
    || current.occurrence_kind !== "departure"
    || next.occurrence_kind !== "arrival"
    || next.sequence !== current.sequence + 1
  ) {
    return null;
  }

  const departureTimestamp = parseTimestamp(current.start_at);
  const arrivalTimestamp = parseTimestamp(next.start_at);

  if (departureTimestamp === null || arrivalTimestamp === null || arrivalTimestamp <= departureTimestamp) {
    return null;
  }

  const durationMinutes = Math.floor((arrivalTimestamp - departureTimestamp) / 60000);
  if (durationMinutes <= 0) {
    return null;
  }

  return {
    durationMinutes,
    durationText: formatTravelDuration(durationMinutes),
    type: current.type,
  };
}
