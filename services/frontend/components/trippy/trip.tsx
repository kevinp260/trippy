"use client";

import { ArrowLeft, CalendarDays, ChevronDown, ChevronUp, CircleUserRound, CloudOff, Download, Ellipsis, ImageIcon, List, ListChecks, Map as MapIcon, MapPin, Navigation, Pencil, Plus, Printer, Ticket, TriangleAlert, Users, Wallpaper } from "lucide-react";
import { usePathname } from "next/navigation";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import type { DestinationCandidate, TripCollaboratorsResponse, TripDashboardResponse, TripMapDataResponse, TripOverviewResponse, TripWeatherResponse, TimelineItem, Trip } from "../../types";
import { DISPLAY_LOCALE } from "../../lib/formatters";
import { onPlanChange } from "../../lib/plan-changed";
import { recentAnswer } from "../../lib/recent-answers";
import { backFromSheet, closeSheet, openSheet, sheetHref, type SheetParams as SheetKeys } from "../../lib/sheet-url";
import { buildTimelineActionRows } from "../../lib/timeline-action-language";
import { AuthGuard } from "../layout/auth-guard";
import { TripFormSheet } from "../forms/trip-form";
import { useAuth } from "../layout/auth-provider";
import { SheetParams } from "../layout/sheet-params";
import { Shell } from "../layout/shell";
import { Split, useWide } from "../layout/split";
import {
  Band, BandDays, BandTail, Button, Countdown, DayStrip, IconButton, IconLink, Line, Lines, MissingHint, missingWords, Note, Notice, People, PlanAdd, PlanDay, PlanGap, PlanList,
  PlanNight, PlanNow, PlanRow, Sheet, StatePanel, TypeTile, useToast,
} from "../kit";
import { formatRequestError, RequestSurface } from "./common";
import { daysUntil, timelineAnchor, timelineLocation, timelineTime, timeStateFor, todayDashboardPath, tripDateRange, tripMapDataToPlaces, tripStatus } from "./data";
import { ItemSheet } from "./item-sheet";
import { TripLoading, TripWaiting } from "./loading";
import { GoogleTripMap, type MapPin as Pin } from "./maps/google-trip-map";
import type { MapTrip } from "./maps/map-data";
import { MapLibreGlobe } from "./maps/maplibre-globe";
import { clock, NextUpCard } from "./next-up";
import {
  buildTimelineSegments, calendarDay, dayCities, entriesBegun, gapSheet, gapDurationLabel, gapEndsAt, gapWorthShowing, missingDetailsForEntry, nextOnPlan, planDays, planNights,
  planStretches, stretchLabel, timelineItemTitle, timelineSubtitle, timesText, travelDuration, zonedTimeFormatter, type PlanDayGroup, type TimelineDisplayEntry,
} from "./plan-data";
import styles from "./plan-screens.module.css";
import { isTight } from "./tight-gap";
import { thingsToSort } from "./to-sort";
import { TripAfter, useTripPhotos } from "./trip-after";
import { CoverSheet } from "./trip-cover";
import { TripPeople } from "./trip-people";
import { TripPlaces } from "./trip-places";
import { hasBeen } from "./undated";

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

/** The part of a trip's plan that holds a day: `day-2026-12-25`. */
const dayId = (key: string) => `day-${key}`;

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

/** The map over the plan. The plan stays where it was, out of reach until it closes. */
function MapLayer({ children }: { children: ReactNode }) {
  useEffect(() => {
    const plan = document.getElementById("trip-plan");
    if (plan) plan.inert = true;
    return () => { if (plan) plan.inert = false; };
  }, []);
  return <div className={styles.mapLayer}>{children}</div>;
}

/**
 * A trip: what is next, then its days.
 *
 * The same screen answers "what now?" during a trip and "what is the plan?"
 * before it, so Today and the trip's own page are this one component. While
 * the trip is on it opens at today and the days behind are folded away.
 */
export function TripPage({ tripId }: { tripId: string }) {
  const pathname = usePathname();
  const toast = useToast();
  const { authorizedRequest, isAuthenticated, ready } = useAuth();
  // What it showed a moment ago, if it was open then. It is asked again anyway.
  const [overview, setOverview] = useState(() => recentAnswer<TripOverviewResponse>(`/trips/${tripId}/overview/`));
  const [mapData, setMapData] = useState(() => recentAnswer<TripMapDataResponse>(`/trips/${tripId}/map-data/`));
  const [destinationCandidates, setDestinationCandidates] = useState<DestinationCandidate[]>([]);
  const [weather, setWeather] = useState<TripWeatherResponse | null>(null);
  const [city, setCity] = useState<string | null>(null);
  // Everyone but the owner. Only the owner may ask who they are.
  const [people, setPeople] = useState<string[]>([]);
  const [showEarlierDays, setShowEarlierDays] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notRefreshed, setNotRefreshed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const stripRef = useRef<HTMLDivElement>(null);
  // Whether there is a plan on the screen, for a refresh that fails. One answer
  // of three may have come, and that shows nothing.
  const shown = useRef(false);
  shown.current = Boolean(overview && mapData);
  const wide = useWide();

  // The countdown, the present on the line and what is past move with the clock.
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(interval);
  }, []);

  const loadTrip = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotRefreshed(false);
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
      const message = formatRequestError(loadError, "Unable to load this trip.");
      // The plan from a moment ago is worth more than a page that says no.
      if (shown.current) setNotRefreshed(true);
      else setError(message);
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest, tripId]);

  useEffect(() => {
    if (!ready || !isAuthenticated) return;
    void loadTrip();
  }, [isAuthenticated, loadTrip, ready, reloadKey]);

  const trip = overview?.trip ?? null;
  const showTrip = useCallback((changed: Trip) => setOverview((current) => current && { ...current, trip: changed }), []);
  // Photos and no dates: it has been, only nobody wrote down when.
  const undatedPast = Boolean(trip && overview && hasBeen(trip, overview.items, now));
  const status = !trip ? null : undatedPast ? "Completed" : tripStatus(trip);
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

  const askPeople = Boolean(trip?.is_owner && trip.collaborator_count);
  useEffect(() => {
    if (!askPeople) {
      setPeople([]);
      return undefined;
    }
    let cancelled = false;
    void authorizedRequest<TripCollaboratorsResponse>(`/trips/${tripId}/members/`)
      .then((response) => { if (!cancelled) setPeople(response.memberships.map((entry) => entry.user.username)); })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [askPeople, authorizedRequest, tripId]);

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
  const localityOf = useCallback(
    (placeId: string | null) => mapData?.places.find((entry) => entry.place.id === placeId)?.place.effective_locality_name ?? null,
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
  const cities = useMemo(() => dayCities(days, nights, localityOf), [days, localityOf, nights]);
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

  // Something was added from the sheet: show the plan with it, at its day.
  const arrived = useRef<string | null>(null);
  useEffect(() => onPlanChange((change) => {
    if (change.tripId !== tripId) return;
    arrived.current = change.day;
    void loadTrip();
  }), [loadTrip, tripId]);
  useEffect(() => {
    const day = arrived.current;
    if (!day || !days.some((entry) => entry.key === day)) return;
    arrived.current = null;
    openDay(day);
  // Once per change, when the plan that holds it is here.
  }, [days]);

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
      return from && to && !isPast(to.id) && (warning.minutes < 0 || isTight(from, to)) ? [{ from, to, minutes: warning.minutes }] : [];
    });
    // Something without a day is an idea, and nothing is missing from an idea.
    const missing = days.flatMap((day) => day.entries).flatMap((entry) => {
      const what = missingDetailsForEntry(entry);
      return what.length && !isPast(entry.gapSource.id) ? [{ entry, what }] : [];
    });
    return { tight, missing, count: tight.length + missing.length };
  }, [days, isCurrent, items, now, overview?.summary.tight_gap_warnings]);

  async function downloadCalendar() {
    setCalendarLoading(true);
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
      toast(formatRequestError(downloadError, "Unable to export this trip calendar."));
    } finally {
      setCalendarLoading(false);
    }
  }

  /**
   * What the map shows: the chosen day in order, or everything the trip has
   * when that day has nothing with a place.
   */
  const { pins, pinsAreDay } = useMemo(() => {
    const at = (item: TimelineItem): Pin | null => {
      const saved = mapData?.places.find((entry) => entry.place.id === item.place)?.place;
      const longitude = Number(item.longitude ?? saved?.effective_longitude ?? Number.NaN);
      const latitude = Number(item.latitude ?? saved?.effective_latitude ?? Number.NaN);
      if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) return null;
      return { id: item.id, name: timelineItemTitle(item), coordinates: [longitude, latitude], next: item.id === nextId };
    };
    const seen = new Set<string>();
    const dayPins = (days.find((day) => day.key === markedDay)?.entries ?? [])
      .flatMap((entry) => [entry.primary, entry.secondary])
      .flatMap((item) => {
        const moment = item ? timelineAnchor(item) : null;
        const place = item ? at(item) : null;
        // The time it has in the plan, so the two can be read side by side.
        const pin = place && item && moment ? { ...place, label: clock(moment, item.timezone) } : place;
        const spot = pin?.coordinates.join() ?? "";
        if (!pin || seen.has(spot)) return [];
        seen.add(spot);
        return [pin];
      });
    if (dayPins.length) return { pins: dayPins, pinsAreDay: true };
    const cityPins = (mapData?.destinations ?? []).flatMap<Pin>((entry) => (
      entry.effective_longitude === null || entry.effective_latitude === null
        ? []
        : [{ id: entry.id, name: entry.label, label: entry.label, coordinates: [Number(entry.effective_longitude), Number(entry.effective_latitude)] }]
    ));
    const placePins = mapPlaces.flatMap<Pin>((place) => (place.coordinates ? [{ id: place.id, name: place.name, coordinates: place.coordinates }] : []));
    return { pins: cityPins.length ? cityPins : placePins, pinsAreDay: false };
  }, [days, mapData, mapPlaces, markedDay, nextId]);

  const itemHref = (id: string) => sheetHref(`/trips/${tripId}`, { item: id });
  const openItem = (id: string) => openSheet({ item: id });
  type Start = Pick<SheetKeys, "kind" | "date">;
  const addHref = (from: Start) => sheetHref(`/trips/${tripId}`, { open: "add", ...from });
  const openAdd = (from: Start) => openSheet({ open: "add", ...from });

  /** One row of the plan, the gap after it, and the present moment where it falls. */
  function renderEntry(entry: TimelineDisplayEntry, nowFallsAfter: boolean, idea = false) {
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
    const missing = state === "past" || idea ? [] : missingDetailsForEntry(entry);
    const ticketHref = item.primary_ticket_url
      ?? (item.primary_ticket_attachment ? `/api/proxy/attachments/${item.primary_ticket_attachment.id}/download/` : null);

    const wayThere = item.directions_url || item.maps_url;

    const shownGap = gapWorthShowing(entry, items);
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
          tile={<TypeTile state={idea ? "idea" : state === "past" ? "past" : state === "now" || state === "next" ? "now" : undefined} type={item.type} />}
          time={idea ? "" : first?.value || timelineTime(item)}
          // Said only when the time is not simply when it starts.
          timeNote={first && first.tone === "warning" ? first.label : undefined}
          title={timelineItemTitle(entry.kind === "travel_leg" ? entry.primary : item)}
          // The ticket is what a queue asks for; the way there comes second.
          trailing={state === "past" ? null : ticketHref ? (
            <IconLink href={ticketHref} icon={Ticket} label={`Ticket, ${timelineItemTitle(item)}`} newTab />
          ) : wayThere ? (
            <IconLink href={wayThere} icon={item.directions_url ? Navigation : MapPin} label={`${item.directions_url ? "Directions" : "Map"}, ${timelineItemTitle(item)}`} newTab />
          ) : null}
        >
          {missing.length ? missing.map((what) => <MissingHint key={what} what={what} />) : null}
        </PlanRow>
        {nowFallsAfter ? <PlanNow label={clock(new Date(now).toISOString(), trip?.timezone)} /> : null}
        {gap ? (
          <PlanGap
            action={canEdit ? (
              <Button compact onClick={() => openSheet(gapSheet(entry.gapSource, items))} variant="quiet">{free ? "Add something" : "Plan the way"}</Button>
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
    return <PlanNight href={addHref({ kind: "hotel", date: day.key })} onOpen={() => openAdd({ kind: "hotel", date: day.key })}>No stay for this night. Add one</PlanNight>;
  }

  /** "Barcelona", or "Madrid to Barcelona" on the day you go from one to the other. */
  function cityWords(key: string) {
    const city = cities.get(key);
    const before = cities.get(days[days.findIndex((day) => day.key === key) - 1]?.key ?? "");
    return city && before && before !== city ? `${before} to ${city}` : city;
  }

  function renderDay(day: PlanDayGroup) {
    const isToday = isCurrent && day.key === todayKey;
    const begun = isToday ? entriesBegun(day.entries, now) : -1;
    return (
      <PlanDay
        action={canEdit ? (
          /* Adds straight to this day. */
          <IconButton icon={Plus} label={`Add on ${day.label}`} onClick={() => openAdd({ date: day.key })} tone="ghost" />
        ) : null}
        id={dayId(day.key)}
        key={day.key}
        note={[isToday ? "Today" : null, manyCities ? cityWords(day.key) : null].filter(Boolean).join(", ") || undefined}
        title={day.label}
      >
        {day.entries.length ? (
          <PlanList>
            {begun === 0 ? <PlanNow label={clock(new Date(now).toISOString(), trip?.timezone)} /> : null}
            {day.entries.map((entry, index) => renderEntry(entry, index + 1 === begun))}
          </PlanList>
        ) : canEdit ? (
          <PlanAdd href={addHref({ date: day.key })} onOpen={() => openAdd({ date: day.key })} icon={Plus}>{isToday ? "Nothing planned today" : "Nothing planned"}</PlanAdd>
        ) : <Note>Nothing planned.</Note>}
        {renderNight(day)}
      </PlanDay>
    );
  }

  const manyCities = new Set(cities.values()).size > 1;

  /** Where the trip stands, under its name. */
  const note = (() => {
    if (!trip) return null;
    const places = mapData?.destinations.map((item) => item.label).join(", ") || trip.main_location;
    if (isCurrent) {
      const dayNumber = trip.start_date ? daysUntil(todayKey, trip.start_date) + 1 : null;
      const length = trip.start_date && trip.end_date ? daysUntil(trip.end_date, trip.start_date) + 1 : null;
      const degrees = weather?.status === "ready" && weather.current
        ? [`${Math.round(weather.current.temperature)}${weather.current.units.temperature}`, weatherWords(weather.current.weather_code)].filter(Boolean).join(", ")
        : null;
      return [dayNumber && length && length > 1 ? `Day ${dayNumber} of ${length}` : null, city || trip.main_location || places, degrees].filter(Boolean).join(" · ");
    }
    return [
      trip.start_date || trip.end_date ? tripDateRange(trip) : null,
      places,
    ].filter(Boolean).join(" · ");
  })();

  const map = <GoogleTripMap line={pinsAreDay} onSelect={pinsAreDay ? openItem : undefined} pins={pins} />;
  const names = trip ? [trip.owner_username, ...people] : [];
  const finished = status === "Completed";
  const { photos, cover } = useTripPhotos(trip, finished);
  // A finished trip is its pictures first. Its plan waits under them.
  const [planOpen, setPlanOpen] = useState(false);
  const planShown = !finished || planOpen || Boolean(photos && !photos.length);
  const ahead = status === "Upcoming" || status === "Draft";
  const suggestions = trip && mapData && ahead && canEdit ? thingsToSort({
    trip,
    items,
    nights,
    destinations: mapData.destinations,
    dayOf: (item) => {
      const at = item.start_at || item.be_there_at || item.end_at;
      return at ? calendarDay(at, item.timezone) : null;
    },
    placeWords: (item) => [item.destination_name, placeName(item.destination_place), localityOf(item.destination_place)].filter(Boolean).join(" "),
  }) : [];
  const globeTrip = useMemo<MapTrip[]>(() => (trip && mapData ? [{
    id: trip.id,
    title: trip.title,
    destinations: mapData.destinations.flatMap((entry) => (entry.effective_longitude === null || entry.effective_latitude === null ? [] : [{
      id: entry.id, tripId: trip.id, name: entry.label, country: entry.country_code, address: entry.label, kind: "city" as const,
      coordinates: [Number(entry.effective_longitude), Number(entry.effective_latitude)] as [number, number],
    }])),
  }] : []), [mapData, trip]);
  const ideas = (
    <PlanDay note="Give them a day when you know" title={ahead ? "Ideas" : "No day yet"}>
      <PlanList apart>{undated.map((entry) => renderEntry(entry, false, true))}</PlanList>
    </PlanDay>
  );
  const daysToGo = status === "Upcoming" && trip?.start_date ? daysUntil(trip.start_date, todayKey) : null;
  const scene = !cover && !wide && ahead && globeTrip[0]?.destinations.length ? (
    <MapLibreGlobe dashboardMode onSelectDestination={() => undefined} selectedDestinationId={globeTrip[0].destinations[0].id} selectedTripId={globeTrip[0].id} still trips={globeTrip} />
  ) : undefined;
  const strip = planShown && days.length > 1 && items.length ? (
    <DayStrip
      days={days.map((day) => {
        const date = new Date(`${day.key}T12:00:00`);
        return {
          key: day.key,
          weekday: new Intl.DateTimeFormat(DISPLAY_LOCALE, { weekday: "short" }).format(date),
          day: date.getDate(),
          label: day.label,
          today: day.key === todayKey,
          city: cities.get(day.key),
        };
      })}
      onChange={openDay}
      value={markedDay}
    />
  ) : null;

  // The map is one tap from the days, which stay on screen, or from the band
  // when a trip shows none. It used to float over the plan and cover its buttons.
  const canMap = !wide && pins.length > 0;
  const openMap = () => openSheet({ open: "map" });

  const sortSummary = [
    toSort.tight.length ? plural(toSort.tight.length, "tight connection") : null,
    toSort.missing.length ? `${plural(toSort.missing.length, "plan")} missing something` : null,
  ].filter(Boolean).join(", ");

  return (
    <AuthGuard waiting={<TripLoading />}>
      <Shell bleed busy={loading} currentTrip={trip}>
        <Split id="trip-plan" side={trip && !error ? map : undefined}>
          {loading && !(trip && mapData) ? <TripWaiting /> : null}
          {trip && (mapData || error) ? (
            <Band
              actions={(
                <>
                  {canMap && !strip ? <IconButton icon={MapIcon} label="Map" onClick={openMap} tone="ghost" /> : null}
                  {trip.is_owner ? <button aria-label={`People on this trip: ${names.join(", ")}`} className={styles.people} onClick={() => openSheet({ open: "people" })} type="button"><People names={names} /></button> : <People names={names} />}
                  <IconButton icon={Ellipsis} label="Trip settings" onClick={() => openSheet({ open: "trip" })} tone="ghost" />
                </>
              )}
              leading={pathname.startsWith("/trips/") ? <IconLink href="/trips" icon={ArrowLeft} label="Back to your trips" tone="ghost" /> : undefined}
              backdrop={scene}
              image={cover}
              // While the trip is on, what is next comes before its picture.
              low={isCurrent}
              note={note}
              title={trip.title}
            >
              {daysToGo ? <Countdown value={daysToGo}>{daysToGo === 1 ? "day to go" : "days to go"}</Countdown> : null}
            </Band>
          ) : null}
          {strip ? <BandDays action={canMap ? <IconButton icon={MapIcon} label="Map" onClick={openMap} tone="ghost" /> : null} ref={stripRef}>{strip}</BandDays> : null}

          {!loading && error ? (
            <RequestSurface error={error} noun="trip" onRetry={() => setReloadKey((value) => value + 1)} state="error" />
          ) : null}

          {!error && trip && overview && mapData ? (
            <div className={styles.plan}>
              {undatedPast && canEdit ? (
                <Notice action={<Button compact onClick={() => openSheet({ open: "details" })} variant="quiet">Add dates</Button>} icon={CalendarDays}>This trip has no dates yet.</Notice>
              ) : null}

              {finished ? (
                <TripAfter
                  canEdit={canEdit}
                  cities={new Set([...mapData.destinations.map((entry) => entry.label), ...(mapData.destinations.length ? [] : cities.values())]).size}
                  cityOf={(day) => cities.get(day) ?? null}
                  items={items}
                  onTripChange={showTrip}
                  photos={photos}
                  trip={trip}
                />
              ) : null}

              {nextItem && isCurrent ? (
                <BandTail>
                  <div className={styles.next}>
                    <NextUpCard eyebrow="Next" item={nextItem} now={now} onOpen={() => openItem(nextItem.id)} />
                  </div>
                </BandTail>
              ) : null}

              {suggestions.length ? (
                <PlanDay note="Before you go" title={`${plural(suggestions.length, "thing")} to sort`}>
                  <PlanList>
                    {suggestions.map(({ key, type, title, text, sheet }) => (
                      <PlanRow
                        href={sheetHref(`/trips/${tripId}`, sheet)}
                        key={key}
                        meta={text}
                        onOpen={() => openSheet(sheet)}
                        tile={<TypeTile type={type} />}
                        time=""
                        title={title}
                        trailing={<IconButton icon={Plus} label={`Add: ${title.toLowerCase()}`} onClick={() => openSheet(sheet)} />}
                      />
                    ))}
                  </PlanList>
                </PlanDay>
              ) : null}

              {notRefreshed ? (
                <Notice action={<Button compact onClick={() => void loadTrip()} variant="quiet">Try again</Button>} icon={CloudOff} role="status">
                  This is the plan from a moment ago. The newest one did not load.
                </Notice>
              ) : null}

              {ahead && undated.length ? ideas : null}

              {toSort.count && !finished ? (
                <Notice action={<Button compact onClick={() => openSheet({ open: "sort" })} variant="quiet">Show</Button>} icon={ListChecks}>{sortSummary}</Notice>
              ) : null}

              {finished && photos?.length && items.length ? (
                <Button aria-expanded={planOpen} className={styles.earlier} icon={planOpen ? ChevronUp : ChevronDown} onClick={() => setPlanOpen((value) => !value)} variant="quiet">
                  {planOpen ? "Hide the plan" : "Show the plan"}
                </Button>
              ) : null}
              {!planShown ? null : days.length && items.some((item) => timelineAnchor(item)) ? (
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
                        <PlanAdd href={addHref({ date: stretch.days[0].key })} onOpen={() => openAdd({ date: stretch.days[0].key })} icon={Plus}>Nothing planned</PlanAdd>
                      ) : <Note>Nothing planned.</Note>}
                    </PlanDay>
                  ))}
                  {undated.length && !ahead ? ideas : null}
                </div>
              ) : finished || suggestions.length || undated.length ? null : (
                <StatePanel
                  action={canEdit ? <Button icon={Plus} onClick={() => openAdd({})}>Add the first thing</Button> : null}
                  icon={CalendarDays}
                  title="Nothing planned yet"
                >
                  Start with what is booked: the flight there, or the first night.
                </StatePanel>
              )}

              {isCurrent && weather?.status === "ready" ? (
                <Note>
                  Weather from {weather.attribution.url
                    ? <a href={weather.attribution.url} rel="noreferrer" target="_blank">{weather.attribution.name}</a>
                    : weather.attribution.name}
                  {weather.fetched_at ? `, ${clock(weather.fetched_at)}` : ""}
                </Note>
              ) : null}
            </div>
          ) : null}
        </Split>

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
            // Under the days and over the plan, until there is room for both.
            if (open === "map" && !wide && trip) {
              return (
                <MapLayer>
                  {strip ? <BandDays action={<IconButton icon={List} label="Plan" onClick={closeSheet} tone="ghost" />}>{strip}</BandDays> : null}
                  <div className={styles.map}>{map}</div>
                  {strip ? null : <Button className={styles.mapButton} icon={List} onClick={closeSheet} variant="float">Plan</Button>}
                </MapLayer>
              );
            }
            if (open === "trip" && trip) {
              return (
                <Sheet onClose={closeSheet} title={trip.title}>
                  <Lines>
                    {canEdit ? <Line deeper icon={Pencil} meta={tripDateRange(trip)} onOpen={() => openSheet({ open: "details" })} title="Name and dates" /> : null}
                    {canEdit ? <Line deeper icon={Wallpaper} meta={trip.cover_media ? "Picked from your photos" : trip.media_count ? "Chosen by Trippy" : "No photos yet"} onOpen={() => openSheet({ open: "cover" })} title="Cover photo" /> : null}
                    {trip.is_owner ? <Line deeper icon={Users} meta={people.length ? plural(people.length + 1, "person", "people") : "Only you"} onOpen={() => openSheet({ open: "people" })} title="People" /> : null}
                    <Line deeper icon={MapPin} meta={mapData?.places.length ? `${mapData.places.length} saved` : "None saved yet"} onOpen={() => openSheet({ open: "places" })} title="Places" />
                    <Line icon={ImageIcon} meta={trip.media_count ? plural(trip.media_count, "photo") : "None yet"} title="Memories" to={`/trips/${tripId}/memories`} />
                    <Line icon={Download} meta={calendarLoading ? "Getting it ready" : "A file your calendar can open"} onOpen={calendarLoading ? undefined : () => void downloadCalendar()} title="Add to calendar" />
                    <Line icon={Printer} title="Print the plan" to={`/trips/${tripId}/print`} />
                    {/* A trip's band has its people in the corner where the other pages have you. */}
                    <div className={styles.phoneOnly}><Line icon={CircleUserRound} title="Your account" to="/profile" /></div>
                  </Lines>
                </Sheet>
              );
            }
            if (open === "details" && trip && canEdit) {
              return <TripFormSheet onBack={backFromSheet} onClose={closeSheet} onSaved={() => void loadTrip()} trip={trip} />;
            }
            if (open === "cover" && trip && canEdit) {
              return <CoverSheet onBack={backFromSheet} onClose={closeSheet} onSaved={showTrip} trip={trip} />;
            }
            if (open === "people" && trip?.is_owner) {
              return (
                <Sheet onBack={backFromSheet} onClose={closeSheet} title="On this trip">
                  <TripPeople onChanged={() => void loadTrip()} trip={trip} />
                </Sheet>
              );
            }
            if (open === "places" && mapData) {
              return (
                <Sheet onBack={backFromSheet} onClose={closeSheet} title="Places">
                  <TripPlaces
                    canEdit={canEdit}
                    destinationCandidates={destinationCandidates}
                    mapData={mapData}
                    reload={loadTrip}
                    setDestinationCandidates={setDestinationCandidates}
                    setMapData={setMapData}
                    tripId={tripId}
                  />
                </Sheet>
              );
            }
            if (open === "sort" && overview) {
              return (
                <Sheet onClose={closeSheet} title="Still to sort">
                  <Lines>
                    {toSort.tight.map(({ from, to, minutes }) => (
                      <Line
                        deeper
                        icon={TriangleAlert}
                        key={from.id}
                        meta={minutes < 0 ? `Overlap by ${gapDurationLabel(minutes)}` : `Only ${gapDurationLabel(minutes)} between them`}
                        onOpen={() => (canEdit ? openSheet(gapSheet(from, items)) : openItem(to.id))}
                        title={`${timelineItemTitle(from)}, then ${timelineItemTitle(to)}`}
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
