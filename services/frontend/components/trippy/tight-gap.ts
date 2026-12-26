import type { TimelineItem } from "../../types";

/*
 * Whether a short gap is short for a reason. The server calls every gap under
 * an hour tight, because it only knows the clock. Most of those are fine: the
 * taxi leaves from the hotel you check out of, and "be there by" already has
 * the waiting in it. A warning that is wrong every time you leave a hotel is
 * one nobody reads on the day it is right.
 */

type Stop = Pick<TimelineItem,
  "id" | "type" | "be_there_at" | "start_at" | "place" | "location_name" | "origin_place" | "origin_name" | "destination_place" | "destination_name" | "origin_item" | "destination_item"
>;
type Spot = { place: string | null; name: string | null };

const SCHEDULED: ReadonlyArray<TimelineItem["type"]> = ["flight", "train", "bus"];

const plain = (value: string | null) => (value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Where it leaves you. */
function endOf(item: Stop): Spot {
  return item.type === "transport"
    ? { place: item.destination_place, name: item.destination_name }
    : { place: item.place, name: item.location_name };
}

/** Where it needs you. */
function startOf(item: Stop): Spot {
  return item.type === "transport"
    ? { place: item.origin_place, name: item.origin_name }
    : { place: item.place, name: item.location_name };
}

function sameSpot(a: Spot, b: Spot) {
  if (a.place && b.place) return a.place === b.place;
  const name = plain(a.name);
  return Boolean(name) && name === plain(b.name);
}

/** A short gap between two things on the plan, which leaves too little time. */
export function isTight(from: Stop, to: Stop) {
  // Landing and leaving again on a timetable is tight wherever it is: a queue,
  // a bag, a late arrival. Only "be there by" says that was thought of.
  const connection = SCHEDULED.includes(from.type) && SCHEDULED.includes(to.type);
  const waitingCounted = Boolean(to.be_there_at && to.start_at && to.be_there_at < to.start_at);
  if (connection && !waitingCounted) return true;
  if (to.origin_item === from.id || from.destination_item === to.id) return false;
  const [end, start] = [endOf(from), startOf(to)];
  // A ride is taken to get to what comes next, whatever its end was called.
  // Two saved places say it goes somewhere else.
  const elsewhere = Boolean(end.place && start.place && end.place !== start.place);
  if (from.type === "transport" && waitingCounted && !elsewhere) return false;
  return !sameSpot(end, start);
}
