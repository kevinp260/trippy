"use client";

import { CalendarDays, ChevronDown, ChevronUp, Download, ImageIcon, ListChecks, Map as MapIcon, Pencil, Plus, Printer, Share2, Ticket, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import type { DestinationCandidate, TripDashboardResponse, TripMapDataResponse, TripOverviewResponse, TripWeatherResponse } from "../../types";
import { DISPLAY_LOCALE } from "../../lib/formatters";
import { closeSheet, openSheet, sheetHref } from "../../lib/sheet-url";
import { buildTimelineActionRows } from "../../lib/timeline-action-language";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import type { PageAction } from "../layout/page-chrome";
import { PageHeading } from "../layout/page-heading";
import { SheetParams } from "../layout/sheet-params";
import { Shell } from "../layout/shell";
import {
  Button, Columns, DayStrip, FormMessage, IconLink, Line, Lines, LinkButton, MissingHint, missingWords, Note, Notice, PlanAdd, PlanDay, PlanGap, PlanList,
  PlanNight, PlanNow, PlanRow, Sheet, StatePanel, TypeTile,
} from "../kit";
import { formatRequestError, MapAction, RequestSurface } from "./common";
import { daysUntil, timelineLocation, timelineTime, timeStateFor, todayDashboardPath, tripDateRange, tripMapDataToPlaces, tripStatus } from "./data";
import { ItemSheet } from "./item-sheet";
import { GoogleTripMap } from "./maps/google-trip-map";
import { clock, NextUpCard } from "./next-up";
import {
  buildTimelineSegments, calendarDay, entriesBegun, gapActionHref, gapDurationLabel, gapEndsAt, gapWorthShowing, missingDetailsForEntry, nextOnPlan, planDays, planNights,
  planStretches, stretchLabel, timelineItemTitle, timelineSubtitle, timesText, travelDuration, zonedTimeFormatter, type PlanDayGroup, type TimelineDisplayEntry,
} from "./plan-data";
import styles from "./plan-screens.module.css";
import { TripPlaces } from "./trip-places";

function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

function weatherWords(code: number | null | undefined) {
  if (code === null || code === undefined) return null;
  if (code === 0) return "clear";
  if (code <= 3) return "partly cloudy";
  if (code >= 51 && code <= 67) return "rain";
  if (code >= 71 && code <= 77) return "snow";
  if (code >= 95) return "thunderstorms";
  return null;
}

/** "In 12 days", "Tomorrow": how far off a trip's first day is. */
function countdown(startDate: string, today: string) {
  const days = daysUntil(startDate, today);
  return days === 1 ? "Tomorrow" : `In ${days} days`;
}

/** The part of a trip's plan that holds a day: `day-2026-12-25`. */
const dayId = (key: string) => `day-${key}`;

/** True where the page has a second column to put the map in. */
function useWide() {
  return useSyncExternalStore(
    (listener) => {
      const query = window.matchMedia("(min-width: 1081px)");
      query.addEventListener("change", listener);
      return () => query.removeEventListener("change", listener);
    },
    () => window.matchMedia("(min-width: 1081px)").matches,
    () => true,
  );
}

/**
 * Which day of the plan is on screen, and going to another.
 *
 * Follows the page as it scrolls. A pressed day wins for a moment, because the
 * last days of a plan cannot always reach the top.
 */
function useDayOnScreen(firstDay: string, stripRef: React.RefObject<HTMLDivElement | null>) {
  const [chosen, setChosen] = useState<string | null>(null);
  const pressedAt = useRef(0);

  useEffect(() => {
    let frame = 0;
    function follow() {
      frame = 0;
      if (Date.now() - pressedAt.current < 900) return;
      const line = (stripRef.current?.getBoundingClientRect().bottom ?? 0) + 24;
      let current: string | null = null;
      for (const element of document.querySelectorAll<HTMLElement>("[id^='day-']")) {
        if (element.getBoundingClientRect().top > line) break;
        current = element.id.slice(4);
      }
      setChosen(current);
    }
    function onScroll() {
      if (!frame) frame = window.requestAnimationFrame(follow);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.cancelAnimationFrame(frame);
    };
  }, [stripRef]);

  const goTo = useCallback((key: string, sectionKey: string) => {
    pressedAt.current = Date.now();
    setChosen(key);
    // After a render, so a folded day is there to go to.
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      const target = document.getElementById(dayId(sectionKey));
      const strip = stripRef.current;
      if (!target || !strip) return;
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const stuckTop = Number.parseFloat(getComputedStyle(strip).top) || 0;
      window.scrollTo({
        top: window.scrollY + target.getBoundingClientRect().top - stuckTop - strip.offsetHeight - 8,
        behavior: calm ? "auto" : "smooth",
      });
    }));
  }, [stripRef]);

  return { dayOnScreen: chosen ?? firstDay, goTo };
}

/**
 * A trip: what is next, then its days.
 *
 * The same screen answers "what now?" during a trip and "what is the plan?"
 * before it, so Today and the trip's own page are this one component. While
 * the trip is on it opens at today and the days behind are folded away.
 */
export function TripPage({ tripId }: { tripId: string }) {
  const router = useRouter();
  const { authorizedRequest, isAuthenticated, ready } = useAuth();
  const [overview, setOverview] = useState<TripOverviewResponse | null>(null);
  const [mapData, setMapData] = useState<TripMapDataResponse | null>(null);
  const [destinationCandidates, setDestinationCandidates] = useState<DestinationCandidate[]>([]);
  const [weather, setWeather] = useState<TripWeatherResponse | null>(null);
  const [city, setCity] = useState<string | null>(null);
  const [showEarlierDays, setShowEarlierDays] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const stripRef = useRef<HTMLDivElement>(null);
  const wide = useWide();

  // The countdown, the present on the line and what is past move with the clock.
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(interval);
  }, []);

  const loadTrip = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [overviewResponse, mapResponse, candidateResponse] = await Promise.all([
        authorizedRequest<TripOverviewResponse>(`/trips/${tripId}/overview/`),
        authorizedRequest<TripMapDataResponse>(`/trips/${tripId}/map-data/`),
        authorizedRequest<DestinationCandidate[]>(`/trips/${tripId}/destination-candidates/`),
      ]);
      setOverview(overviewResponse);
      setMapData(mapResponse);
      setDestinationCandidates(candidateResponse);
    } catch (loadError) {
      setError(formatRequestError(loadError, "Unable to load this trip."));
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest, tripId]);

  useEffect(() => {
    if (!ready || !isAuthenticated) return;
    void loadTrip();
  }, [isAuthenticated, loadTrip, ready, reloadKey]);

  const trip = overview?.trip ?? null;
  const status = trip ? tripStatus(trip) : null;
  const isCurrent = status === "Current";
  const todayPath = trip && isCurrent ? todayDashboardPath(trip) : null;

  // Where you are and the weather there. The page does not wait for either,
  // and says nothing when one is missing.
  useEffect(() => {
    if (!todayPath) return;
    let cancelled = false;
    void authorizedRequest<TripDashboardResponse>(todayPath)
      .then((response) => { if (!cancelled) setCity(response.current_city); })
      .catch(() => undefined);
    void authorizedRequest<TripWeatherResponse>(`/trips/${tripId}/weather/`)
      .then((response) => { if (!cancelled) setWeather(response); })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [authorizedRequest, todayPath, tripId]);

  const mapPlaces = useMemo(() => mapData ? tripMapDataToPlaces(mapData) : [], [mapData]);
  // Timeline items carry endpoint places as bare ids. Resolving them here is
  // what turns "Köln to Köln" into the two places actually involved; until the
  // map data arrives it returns null and the stored endpoint text stands in.
  const placeNames = useMemo(
    () => Object.fromEntries((mapData?.places ?? []).map((tripPlace) => [
      tripPlace.place.id,
      tripPlace.label || tripPlace.place.name,
    ])) as Record<string, string>,
    [mapData],
  );
  const placeName = useCallback(
    (placeId: string | null) => (placeId ? placeNames[placeId] ?? null : null),
    [placeNames],
  );

  const items = useMemo(() => overview?.items ?? [], [overview?.items]);
  const canEdit = trip ? trip.access_role !== "reader" : false;
  // Where the trip is, so the plan does not change day under someone who follows it from home.
  const todayKey = calendarDay(new Date(now).toISOString(), isCurrent ? trip?.timezone : null);
  const { days, undated } = useMemo(
    () => planDays(items, trip?.start_date ?? null, trip?.end_date ?? null),
    [items, trip?.end_date, trip?.start_date],
  );
  const nights = useMemo(() => planNights(items), [items]);
  const nextItem = nextOnPlan(items, overview?.summary.next_upcoming_item?.id ?? null, now);
  const nextId = nextItem?.id ?? null;

  const earlierDays = isCurrent ? days.filter((day) => day.key < todayKey) : [];
  const shownDays = isCurrent && !showEarlierDays ? days.filter((day) => day.key >= todayKey) : days;
  const stretches = planStretches(shownDays, isCurrent ? todayKey : null);
  const firstDay = (isCurrent && days.some((day) => day.key === todayKey) ? todayKey : days[0]?.key) ?? "";
  const { dayOnScreen, goTo } = useDayOnScreen(firstDay, stripRef);
  // Several empty days share one line, which keeps the day that was pressed.
  const [pressedDay, setPressedDay] = useState<string | null>(null);
  const stretchOnScreen = stretches.find((stretch) => stretch.kind === "empty" && stretch.days[0].key === dayOnScreen);
  const markedDay = stretchOnScreen?.kind === "empty" && stretchOnScreen.days.some((day) => day.key === pressedDay)
    ? pressedDay as string
    : dayOnScreen;

  function openDay(key: string) {
    setPressedDay(key);
    const earlier = isCurrent && key < todayKey;
    if (earlier) setShowEarlierDays(true);
    const all = earlier ? planStretches(days, todayKey) : stretches;
    const holder = all.find((stretch) => stretch.kind === "empty" && stretch.days.some((day) => day.key === key));
    goTo(key, holder?.kind === "empty" ? holder.days[0].key : key);
  }

  /** What still needs somebody: only what is ahead, and each with a way to settle it. */
  const toSort = useMemo(() => {
    const byId = new Map(items.map((item) => [item.id, item]));
    const isPast = (id: string) => {
      const item = byId.get(id);
      return Boolean(item && isCurrent && timeStateFor(item, now, null) === "past");
    };
    const tight = (overview?.summary.tight_gap_warnings ?? []).flatMap((warning) => {
      const from = byId.get(warning.item_id);
      const to = byId.get(warning.next_item_id);
      return from && to && !isPast(to.id) ? [{ from, to, minutes: warning.minutes }] : [];
    });
    const missing = [...days.flatMap((day) => day.entries), ...undated].flatMap((entry) => {
      const what = missingDetailsForEntry(entry);
      return what.length && !isPast(entry.gapSource.id) ? [{ entry, what }] : [];
    });
    return { tight, missing, count: tight.length + missing.length };
  }, [days, isCurrent, items, now, overview?.summary.tight_gap_warnings, undated]);

  async function downloadCalendar() {
    setCalendarLoading(true);
    setCalendarError(null);
    try {
      const response = await fetch(`/api/proxy/trips/${tripId}/calendar/`);
      if (!response.ok) throw new Error("Unable to export this trip calendar.");
      const url = window.URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `${trip?.title || "trippy-trip"}.ics`;
      link.click();
      window.URL.revokeObjectURL(url);
    } catch (downloadError) {
      setCalendarError(formatRequestError(downloadError, "Unable to export this trip calendar."));
    } finally {
      setCalendarLoading(false);
    }
  }

  /**
   * The trip's actions, declared once: buttons beside the title, icons in the
   * phone's bar, and whatever is not marked behind the dots on both.
   */
  const tripActions: PageAction[] = trip ? [
    ...(canEdit ? [{
      id: "add-item",
      label: "Add",
      icon: Plus,
      href: `/trips/${trip.id}/timeline/new`,
      weight: "primary" as const,
    }] : []),
    // Beside the plan where there is room for it.
    ...(wide ? [] : [{ id: "map", label: "Map", icon: MapIcon, onClick: () => openSheet({ open: "map" }), weight: "shown" as const }]),
    ...(trip.is_owner ? [{
      id: "share",
      label: "Share",
      icon: Share2,
      href: `/trips/${trip.id}/sharing`,
      weight: wide ? "shown" as const : undefined,
    }] : []),
    { id: "memories", label: "Memories", icon: ImageIcon, href: `/trips/${trip.id}/memories` },
    {
      id: "calendar",
      label: calendarLoading ? "Exporting" : "Calendar",
      icon: Download,
      onClick: () => void downloadCalendar(),
      disabled: calendarLoading,
    },
    { id: "print", label: "Print", icon: Printer, href: `/trips/${trip.id}/print` },
    ...(canEdit ? [{
      id: "edit-trip",
      label: "Edit trip",
      icon: Pencil,
      href: `/trips/${trip.id}/edit`,
    }] : []),
  ] : [];

  const itemHref = (id: string) => sheetHref(`/trips/${tripId}`, { item: id });
  const openItem = (id: string) => openSheet({ item: id });

  /** One row of the plan, the gap after it, and the present moment where it falls. */
  function renderEntry(entry: TimelineDisplayEntry, nowFallsAfter: boolean) {
    const item = entry.kind === "travel_leg" && entry.primary.status === "completed" && entry.secondary?.status !== "completed"
      ? entry.secondary ?? entry.primary
      : entry.primary;
    // A travel leg is two occurrences, so its rows are both sets in order, and
    // each is read in its own zone: showing both ends in the viewer's zone is
    // what made a flight look longer than it is.
    const actionRows = entry.kind === "travel_leg"
      ? [
        ...buildTimelineActionRows(entry.primary, zonedTimeFormatter(entry.primary)),
        ...(entry.secondary ? buildTimelineActionRows(entry.secondary, zonedTimeFormatter(entry.secondary)) : []),
      ]
      : buildTimelineActionRows(item, zonedTimeFormatter(item));
    const first = actionRows[0] ?? null;
    const { segments, consumedFirst } = buildTimelineSegments(actionRows);
    const subtitle = timelineSubtitle(entry, item, placeName);
    const duration = entry.kind === "travel_leg" ? travelDuration(entry.primary, entry.secondary) : null;
    const meta = [subtitle?.text, ...timesText(consumedFirst ? segments : segments.slice(1), consumedFirst), duration].filter(Boolean).join(" · ");
    const state = isCurrent ? timeStateFor(item, now, nextId) : "later";
    const missing = state === "past" ? [] : missingDetailsForEntry(entry);
    const ticketHref = item.primary_ticket_url
      ?? (item.primary_ticket_attachment ? `/api/proxy/attachments/${item.primary_ticket_attachment.id}/download/` : null);

    const shownGap = gapWorthShowing(entry);
    const gapEnd = shownGap ? gapEndsAt(entry) : null;
    // Nothing can be done with time that has gone, and once inside a free
    // stretch only what is left of it counts.
    const gap = isCurrent && gapEnd !== null && gapEnd < now ? null : shownGap;
    const free = gap?.label === "free_time";
    const gapMinutes = gap && free && nowFallsAfter && gapEnd !== null ? Math.min(gap.minutes, Math.round((gapEnd - now) / 60000)) : gap?.minutes ?? 0;

    return (
      <Fragment key={entry.key}>
        <PlanRow
          href={itemHref(item.id)}
          meta={meta || undefined}
          onOpen={() => openItem(item.id)}
          state={state}
          tile={<TypeTile state={state === "past" ? "past" : state === "now" || state === "next" ? "now" : undefined} type={item.type} />}
          time={first?.value || timelineTime(item)}
          // Said only when the time is not simply when it starts.
          timeNote={first && first.tone === "warning" ? first.label : undefined}
          title={timelineItemTitle(entry.kind === "travel_leg" ? entry.primary : item)}
          trailing={state !== "past" && (ticketHref || item.maps_url || item.directions_url) ? (
            <>
              {ticketHref ? <LinkButton compact href={ticketHref} icon={Ticket} rel="noreferrer" target="_blank" title="Ticket" variant="secondary">Ticket</LinkButton> : null}
              <MapAction compact source={item} />
            </>
          ) : null}
        >
          {missing.length ? missing.map((what) => <MissingHint key={what} what={what} />) : null}
        </PlanRow>
        {nowFallsAfter ? <PlanNow label={clock(new Date(now).toISOString(), trip?.timezone)} /> : null}
        {gap ? (
          <PlanGap
            action={canEdit ? (
              <LinkButton compact href={gapActionHref(tripId, entry.gapSource, items)} variant="quiet">{free ? "Add something" : "Plan the way"}</LinkButton>
            ) : null}
            kind={free ? "free" : gap.label === "tight" ? "tight" : "overlap"}
          >
            {free
              ? `${gapDurationLabel(gapMinutes)} free`
              : gap.label === "tight" ? `Tight: ${gapDurationLabel(gap.minutes)}` : `Overlaps by ${gapDurationLabel(gap.minutes)}`}
          </PlanGap>
        ) : null}
      </Fragment>
    );
  }

  /** The night after a day: where you sleep, or that nothing covers it yet. */
  function renderNight(day: PlanDayGroup) {
    const stay = nights.get(day.key);
    if (stay) {
      // On the day you check in, the stay is a row already.
      if (day.entries.some((entry) => entry.primary.id === stay.id)) return null;
      return <PlanNight href={itemHref(stay.id)} onOpen={() => openItem(stay.id)}>{stay.location_name || stay.plan_title || timelineLocation(stay)}</PlanNight>;
    }
    const lastDay = day.key === days[days.length - 1]?.key;
    const travelling = day.entries.some((entry) => {
      const until = entry.secondary?.start_at || entry.secondary?.end_at;
      return Boolean(until && calendarDay(until, entry.secondary?.timezone) > day.key);
    });
    // Only once a trip has a stay at all: before that it is all still open.
    if (!nights.size || lastDay || travelling || !canEdit || (isCurrent && day.key < todayKey)) return null;
    return <PlanNight href={`/trips/${tripId}/timeline/new?template=hotel&date=${day.key}`}>No stay for this night. Add one</PlanNight>;
  }

  function renderDay(day: PlanDayGroup) {
    const isToday = isCurrent && day.key === todayKey;
    const begun = isToday ? entriesBegun(day.entries, now) : -1;
    return (
      <PlanDay
        action={canEdit ? (
          /* Adds straight to this day: the form starts on its date. */
          <IconLink href={`/trips/${tripId}/timeline/new?date=${day.key}`} icon={Plus} label={`Add on ${day.label}`} tone="ghost" />
        ) : null}
        id={dayId(day.key)}
        key={day.key}
        note={isToday ? "Today" : undefined}
        title={day.label}
      >
        {day.entries.length ? (
          <PlanList>
            {begun === 0 ? <PlanNow label={clock(new Date(now).toISOString(), trip?.timezone)} /> : null}
            {day.entries.map((entry, index) => renderEntry(entry, index + 1 === begun))}
          </PlanList>
        ) : canEdit ? (
          <PlanAdd href={`/trips/${tripId}/timeline/new?date=${day.key}`} icon={Plus}>{isToday ? "Nothing planned today" : "Nothing planned"}</PlanAdd>
        ) : <Note>Nothing planned.</Note>}
        {renderNight(day)}
      </PlanDay>
    );
  }

  const heading = (() => {
    if (!trip) return null;
    const places = mapData?.destinations.map((item) => item.label).join(", ") || trip.main_location;
    if (isCurrent) {
      const dayNumber = trip.start_date ? daysUntil(todayKey, trip.start_date) + 1 : null;
      const length = trip.start_date && trip.end_date ? daysUntil(trip.end_date, trip.start_date) + 1 : null;
      const degrees = weather?.status === "ready" && weather.current
        ? [`${Math.round(weather.current.temperature)}${weather.current.units.temperature}`, weatherWords(weather.current.weather_code)].filter(Boolean).join(", ")
        : null;
      return {
        eyebrow: dayNumber && length && length > 1 ? `Day ${dayNumber} of ${length}` : "Today",
        copy: [city || trip.main_location || places, degrees].filter(Boolean).join(" · "),
      };
    }
    if (status === "Upcoming" && trip.start_date) {
      return { eyebrow: countdown(trip.start_date, todayKey), copy: [tripDateRange(trip), places].filter(Boolean).join(" · ") };
    }
    return { eyebrow: tripDateRange(trip), copy: trip.description || places || undefined };
  })();

  const map = mapPlaces.length ? (
    <div className={styles.mapFrame}>
      <GoogleTripMap compact onBack={() => router.push("/globe")} places={mapPlaces} tripId={tripId} />
    </div>
  ) : <Note>Places show on a map here once they have a location.</Note>;

  const sortSummary = [
    toSort.tight.length ? plural(toSort.tight.length, "tight connection") : null,
    toSort.missing.length ? `${plural(toSort.missing.length, "plan")} missing something` : null,
  ].filter(Boolean).join(", ");

  return (
    <AuthGuard>
      <Shell busy={loading} currentTrip={trip}>
        {trip && heading ? (
          <PageHeading copy={heading.copy} eyebrow={heading.eyebrow} pageActions={tripActions} subtitle={heading.eyebrow} title={trip.title} />
        ) : null}
        {calendarError ? <FormMessage>{calendarError}</FormMessage> : null}

        {!loading && error ? (
          <RequestSurface error={error} noun="trip" onRetry={() => setReloadKey((value) => value + 1)} state="error" />
        ) : null}

        {!error && trip && overview && mapData ? (
          <Columns
            aside={(
              <>
                {wide ? map : null}
                <TripPlaces
                  canEdit={canEdit}
                  destinationCandidates={destinationCandidates}
                  mapData={mapData}
                  reload={loadTrip}
                  setDestinationCandidates={setDestinationCandidates}
                  setMapData={setMapData}
                  tripId={tripId}
                />
                {isCurrent && weather?.status === "ready" ? (
                  <Note>
                    Weather from {weather.attribution.url
                      ? <a href={weather.attribution.url} rel="noreferrer" target="_blank">{weather.attribution.name}</a>
                      : weather.attribution.name}
                    {weather.fetched_at ? `, ${clock(weather.fetched_at)}` : ""}
                  </Note>
                ) : null}
              </>
            )}
          >
            <div className={styles.column}>
              {items.length && days.length > 1 ? (
                <div className={styles.strip} ref={stripRef}>
                  <DayStrip
                    days={days.map((day) => {
                      const date = new Date(`${day.key}T12:00:00`);
                      return {
                        key: day.key,
                        weekday: new Intl.DateTimeFormat(DISPLAY_LOCALE, { weekday: "short" }).format(date),
                        day: date.getDate(),
                        label: day.label,
                        today: day.key === todayKey,
                      };
                    })}
                    onChange={openDay}
                    value={markedDay}
                  />
                </div>
              ) : null}

              <div className={styles.plan}>
                {nextItem && status !== "Completed" ? (
                  <NextUpCard eyebrow={isCurrent ? "Next up" : "First up"} item={nextItem} now={now} onOpen={() => openItem(nextItem.id)} />
                ) : null}

                {toSort.count && status !== "Completed" ? (
                  <Notice action={<Button compact onClick={() => openSheet({ open: "sort" })} variant="quiet">Show</Button>} icon={ListChecks}>{sortSummary}</Notice>
                ) : null}

                {items.length ? (
                  <div>
                    {earlierDays.length ? (
                      <Button
                        aria-expanded={showEarlierDays}
                        className={styles.earlier}
                        icon={showEarlierDays ? ChevronUp : ChevronDown}
                        onClick={() => setShowEarlierDays((value) => !value)}
                        variant="quiet"
                      >
                        {showEarlierDays ? "Hide earlier days" : plural(earlierDays.length, "earlier day")}
                      </Button>
                    ) : null}
                    {stretches.map((stretch) => stretch.kind === "day" ? renderDay(stretch.day) : (
                      <PlanDay
                        id={dayId(stretch.days[0].key)}
                        key={stretch.days[0].key}
                        note={plural(stretch.days.length, "day")}
                        title={stretchLabel(stretch.days)}
                      >
                        {canEdit ? (
                          <PlanAdd href={`/trips/${tripId}/timeline/new?date=${stretch.days[0].key}`} icon={Plus}>Nothing planned</PlanAdd>
                        ) : <Note>Nothing planned.</Note>}
                      </PlanDay>
                    ))}
                    {undated.length ? (
                      <PlanDay note="Ideas and loose ends" title="No day yet">
                        <PlanList>{undated.map((entry) => renderEntry(entry, false))}</PlanList>
                      </PlanDay>
                    ) : null}
                  </div>
                ) : (
                  <StatePanel
                    action={canEdit ? <LinkButton href={`/trips/${tripId}/timeline/new`} icon={Plus}>Add the first thing</LinkButton> : null}
                    icon={CalendarDays}
                    title="Nothing planned yet"
                  >
                    Start with what is booked: the flight there, or the first night.
                  </StatePanel>
                )}
              </div>
            </div>
          </Columns>
        ) : null}

        <SheetParams>
          {(params) => {
            const itemId = params.get("item");
            const open = params.get("open");
            if (itemId && overview) {
              return (
                <ItemSheet
                  itemId={itemId}
                  items={items}
                  key={itemId}
                  notice={params.get("notice")}
                  onChanged={loadTrip}
                  onClose={closeSheet}
                  tripId={tripId}
                  tripPlaces={mapData?.places ?? []}
                />
              );
            }
            if (open === "map") return <Sheet onClose={closeSheet} title="Map"><div className={styles.mapSheet}>{map}</div></Sheet>;
            if (open === "sort" && overview) {
              return (
                <Sheet onClose={closeSheet} title="Still to sort">
                  <Lines>
                    {toSort.tight.map(({ from, to, minutes }) => (
                      <Line
                        icon={TriangleAlert}
                        key={from.id}
                        meta={minutes < 0 ? `Overlap by ${gapDurationLabel(minutes)}` : `Only ${gapDurationLabel(minutes)} between them`}
                        title={`${timelineItemTitle(from)}, then ${timelineItemTitle(to)}`}
                        to={canEdit ? gapActionHref(tripId, from, items) : itemHref(to.id)}
                      />
                    ))}
                    {toSort.missing.map(({ entry, what }) => (
                      <Line
                        deeper
                        key={entry.key}
                        leading={<TypeTile type={entry.primary.type} />}
                        meta={what.map((key, index) => index ? missingWords(key).toLowerCase() : missingWords(key)).join(", ")}
                        onOpen={() => openItem(entry.primary.id)}
                        title={timelineItemTitle(entry.primary)}
                      />
                    ))}
                  </Lines>
                </Sheet>
              );
            }
            return null;
          }}
        </SheetParams>
      </Shell>
    </AuthGuard>
  );
}
