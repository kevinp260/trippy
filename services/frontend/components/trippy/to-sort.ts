import type { SheetParams } from "../../lib/sheet-url";
import type { TimelineItem, TimelineItemType, Trip, TripDestination } from "../../types";

/**
 * What a coming trip still has to have, worked out from its dates, its places
 * and what is on the plan: a way there and back, a bed for each night, and a
 * way from one city to the next. Each comes with the sheet that settles it.
 */
export type Suggestion = { key: string; type: TimelineItemType; title: string; text: string; sheet: SheetParams };

const RIDES: readonly TimelineItemType[] = ["flight", "train", "bus", "transport"];
const DAY = 86400000;
const moved = (day: string, by: number) => new Date(Date.parse(`${day}T00:00:00Z`) + by * DAY).toISOString().slice(0, 10);

export function thingsToSort({ trip, items, nights, destinations, dayOf, placeWords }: {
  trip: Pick<Trip, "start_date" | "end_date">;
  items: readonly TimelineItem[];
  /** The nights a stay covers, by day. */
  nights: ReadonlyMap<string, unknown>;
  destinations: readonly Pick<TripDestination, "label">[];
  /** The day an item is on, where it happens. */
  dayOf: (item: TimelineItem) => string | null;
  /** Everything a ride's far end is called: its place, its city. */
  placeWords: (item: TimelineItem) => string;
}): Suggestion[] {
  const { start_date: start, end_date: end } = trip;
  const found: Suggestion[] = [];
  if (!destinations.length) {
    found.push({ key: "where", type: "custom", title: "Where you go", text: "Not on the globe yet", sheet: { open: "places" } });
  }
  if (!start) {
    found.push({ key: "when", type: "event", title: "When you go", text: "No dates yet", sheet: { open: "details" } });
    return found;
  }

  const cities = destinations.map((entry) => entry.label).filter((label, index, all) => label && label !== all[index - 1]);
  const rides = items.filter((item) => RIDES.includes(item.type) && item.status !== "cancelled");
  const on = (item: TimelineItem) => dayOf(item) ?? "";

  const there = rides.some((ride) => on(ride) && on(ride) <= moved(start, 1));
  if (!there) {
    found.push({ key: "there", type: "flight", title: "How you get there", text: cities[0] ? `Nothing to ${cities[0]} yet` : "Nothing planned yet", sheet: { open: "add", kind: "flight", date: start } });
  }

  if (end && end > start) {
    const open: string[] = [];
    for (let night = start; night < end; night = moved(night, 1)) if (!nights.has(night)) open.push(night);
    if (open.length) {
      found.push({ key: "sleep", type: "hotel", title: "Where you sleep", text: `${open.length} ${open.length === 1 ? "night" : "nights"} without a stay`, sheet: { open: "add", kind: "hotel", date: open[0] } });
    }
  }

  cities.slice(1).forEach((city, index) => {
    const reached = rides.some((ride) => placeWords(ride).toLowerCase().includes(city.toLowerCase()));
    if (!reached) {
      found.push({ key: `to ${city}`, type: "train", title: `${cities[index]} to ${city}`, text: "Nothing between them yet", sheet: { open: "add", kind: "train" } });
    }
  });

  // Once there is a way there, the way back is the next question.
  if (there && end && end > start && !rides.some((ride) => on(ride) >= moved(end, -1))) {
    found.push({ key: "back", type: "flight", title: "How you get back", text: "Nothing home yet", sheet: { open: "add", kind: "flight", date: end } });
  }
  return found;
}
