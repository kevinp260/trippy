import type { TimelineItem, Trip } from "../../types";

/** "Summer 2022" without dates still says when it was. */
export function yearInTitle(title: string) {
  return title.match(/\b(?:19|20)\d\d\b/)?.[0] ?? null;
}

/**
 * Whether a trip without dates has been: its name is a year gone by, or there
 * are photos of it. Something still ahead on its plan says it has not, and so
 * does a year to come in its name.
 */
export function hasBeen(
  trip: Pick<Trip, "title" | "start_date" | "end_date" | "media_count">,
  items: ReadonlyArray<Pick<TimelineItem, "be_there_at" | "start_at" | "end_at">>,
  now: number,
) {
  if (trip.start_date || trip.end_date) return false;
  const thisYear = String(new Date(now).getFullYear());
  const year = yearInTitle(trip.title);
  if (year && year > thisYear) return false;
  const ahead = items.some((item) => {
    const last = item.end_at || item.start_at || item.be_there_at;
    return Boolean(last && new Date(last).getTime() > now);
  });
  return !ahead && Boolean(trip.media_count || (year && year < thisYear));
}
