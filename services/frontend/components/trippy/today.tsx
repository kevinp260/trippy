"use client";

import { ArrowRight, CircleDashed, Plus } from "lucide-react";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";

import type { GlobeResponse, GlobeTrip, TimelineItem, TripDashboardResponse, TripMapDataResponse, TripWeatherResponse } from "../../types";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { GoogleTripMap } from "./maps/google-trip-map";
import { buildExternalMapUrl } from "./maps/map-data";
import styles from "./plan-screens.module.css";
import {
  chooseCurrentTrip,
  daysUntil,
  formatDayHeading,
  localDateKey,
  missingDetailKeys,
  timelineLocation,
  timelineTime,
  timeStateFor,
  tripMapDataToPlaces,
  todayDashboardPath,
  tripStatus,
} from "./data";
import { DISPLAY_LOCALE } from "../../lib/formatters";
import { formatRequestError, MapAction, RequestSurface, resolveMapSource } from "./common";
import { NextUpCard } from "./next-up";
import {
  Badge, Columns, Disclosure, Fact, Facts, Line, Lines, LinkButton, MissingHint, Note, PlaceTile, PlanDay, PlanGap, PlanList, PlanRow, Section, TypeTile,
} from "../kit";
import { Shell } from "../layout/shell";
import { PageHeading } from "../layout/page-heading";

function weatherLabel(code: number | null | undefined) {
  if (code === 0) return "Clear";
  if (code !== null && code !== undefined && code <= 3) return "Partly cloudy";
  if (code !== null && code !== undefined && code >= 51 && code <= 67) return "Rain";
  if (code !== null && code !== undefined && code >= 71 && code <= 77) return "Snow";
  if (code !== null && code !== undefined && code >= 95) return "Thunderstorms";
  return "Conditions available";
}

function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

/** "in 12 days", "tomorrow": how far off a trip's first day is. */
function countdownLabel(days: number) {
  if (days <= 0) return "today";
  if (days === 1) return "tomorrow";
  return `in ${days} days`;
}

/** The browser's zone, to tell whether the trip's needs naming beside a time. */
function browserTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

/** "Madrid" out of "Europe/Madrid", for "Madrid time". */
function zoneCity(timeZone: string) {
  return timeZone.split("/").pop()?.replaceAll("_", " ") ?? timeZone;
}

function checkOutLabel(value: string) {
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

/** The saved places a set of moments happen at, by place id. */
function placeIdsOf(items: readonly (TimelineItem | null)[]) {
  const ids = new Set<string>();
  for (const item of items) {
    if (!item) continue;
    for (const id of [item.place, item.origin_place, item.destination_place]) {
      if (id) ids.add(id);
    }
  }
  return ids;
}

/**
 * One day's moments, with the time cue on each, named hints for what is
 * missing, and a tight gap drawn where one follows it.
 */
function MomentList({ items, tripId, now, nextId, tightGaps }: {
  items: TimelineItem[];
  tripId: string;
  now: number;
  nextId: string | null;
  tightGaps: ReadonlyMap<string, number>;
}) {
  return (
    <PlanList>
      {items.map((item, index) => {
        const state = timeStateFor(item, now, nextId);
        const missing = missingDetailKeys(item);
        // A tight connection that is already behind you is nothing to act on.
        const following = items[index + 1];
        const gapAhead = following ? timeStateFor(following, now, nextId) !== "past" : true;
        const gap = gapAhead ? tightGaps.get(item.id) : undefined;
        return (
          <Fragment key={item.id}>
            <PlanRow
              href={`/trips/${tripId}/timeline/${item.id}`}
              meta={timelineLocation(item)}
              state={state}
              tile={<TypeTile state={state === "past" ? "past" : state === "now" || state === "next" ? "now" : undefined} type={item.type} />}
              time={timelineTime(item)}
              title={item.display_title}
            >
              {missing.length && state !== "past" ? missing.map((what) => <MissingHint key={what} what={what} />) : null}
            </PlanRow>
            {gap !== undefined ? (
              <PlanGap kind={gap < 0 ? "overlap" : "tight"}>
                {gap < 0 ? `Overlaps the next one by ${Math.abs(gap)} min` : `Tight: ${gap} min to connect`}
              </PlanGap>
            ) : null}
          </Fragment>
        );
      })}
    </PlanList>
  );
}

export function Today() {
  const { authorizedRequest, isAuthenticated, ready } = useAuth();
  const [trip, setTrip] = useState<GlobeTrip | null>(null);
  const [dashboard, setDashboard] = useState<TripDashboardResponse | null>(null);
  const [weather, setWeather] = useState<TripWeatherResponse | null>(null);
  const [mapData, setMapData] = useState<TripMapDataResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  // Countdowns and the past/now/next cues move with the clock.
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(interval);
  }, []);

  const loadToday = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const globe = await authorizedRequest<GlobeResponse>("/trips/globe/");
      const selectedTrip = chooseCurrentTrip(globe.trips);
      setTrip(selectedTrip);
      if (!selectedTrip) {
        setDashboard(null);
        setMapData(null);
        setWeather(null);
        return;
      }
      const [dashboardResponse, weatherResponse, mapResponse] = await Promise.all([
        authorizedRequest<TripDashboardResponse>(todayDashboardPath(selectedTrip)),
        authorizedRequest<TripWeatherResponse>(`/trips/${selectedTrip.id}/weather/`),
        authorizedRequest<TripMapDataResponse>(`/trips/${selectedTrip.id}/map-data/`),
      ]);
      setDashboard(dashboardResponse);
      setWeather(weatherResponse);
      setMapData(mapResponse);
    } catch (loadError) {
      setError(formatRequestError(loadError, "Unable to load the current trip dashboard."));
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest]);

  useEffect(() => {
    if (!ready || !isAuthenticated) return;
    void loadToday();
  }, [isAuthenticated, loadToday, ready, reloadKey]);

  const upcoming = Boolean(trip && trip.start_date && tripStatus(trip) === "Upcoming");
  const daysAway = upcoming && trip?.start_date ? daysUntil(trip.start_date, localDateKey()) : 0;
  const destination = trip?.main_location || trip?.title || "Your trip";
  const lodging = dashboard?.current_lodging ?? null;
  // Before the trip, Next up is the first moment of day one.
  const nextItem = dashboard ? (upcoming ? dashboard.today_items[0] ?? null : dashboard.next_item) : null;
  const where = dashboard?.current_city || trip?.main_location || weather?.location?.source.label || "your trip";

  // Today's places only: the ones today's moments and tonight's stay use.
  const todayPlaces = useMemo(() => {
    if (!mapData || !dashboard) return [];
    const ids = placeIdsOf([...dashboard.today_items, lodging]);
    return tripMapDataToPlaces(mapData).filter((place) => ids.has(place.id));
  }, [dashboard, lodging, mapData]);
  const mapProviderOn = Boolean(process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY && process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID);

  const tightGaps = useMemo(() => new Map(
    (dashboard?.alerts.tight_gap_warnings ?? []).map((warning) => [warning.item_id, warning.minutes] as const),
  ), [dashboard]);

  // Tomorrow: its first two moments, and any later one that needs something
  // done tonight (a missing detail or a tight connection).
  const tomorrow = useMemo(() => {
    const items = dashboard?.tomorrow_items ?? [];
    const shown = items.filter((item, index) => index < 2 || missingDetailKeys(item).length > 0 || tightGaps.has(item.id));
    return { shown, hidden: items.length - shown.length };
  }, [dashboard, tightGaps]);

  const headingCopy = (() => {
    if (!dashboard) return "";
    if (upcoming) return `Starts ${formatDayHeading(dashboard.date)}`;
    const zone = browserTimeZone();
    const day = formatDayHeading(dashboard.date);
    return zone && zone !== dashboard.timezone ? `${day} · ${zoneCity(dashboard.timezone)} time` : day;
  })();

  const tripMissing = dashboard?.summary.missing_information ?? [];
  const shownTripMissing = tripMissing.slice(0, 5);

  return (
    <AuthGuard>
      <Shell busy={loading} currentTrip={trip}>
        {trip && dashboard ? (
          <PageHeading
            status={weather?.status === "ready" && weather.current ? (
              <Badge tone="neutral">
                {Math.round(weather.current.temperature)}{weather.current.units.temperature} · {weatherLabel(weather.current.weather_code)}
              </Badge>
            ) : <Badge tone="neutral">Weather unavailable</Badge>}
            copy={headingCopy}
            eyebrow={trip.title}
            title={upcoming ? `${destination} ${countdownLabel(daysAway)}` : `Today in ${where}`}
          />
        ) : null}

        {!loading && error ? (
          <RequestSurface error={error} noun="today's plans" onRetry={() => setReloadKey((value) => value + 1)} state="error" />
        ) : null}
        {!loading && !error && !trip ? (
          <RequestSurface
            action={<LinkButton href="/trips/new" icon={Plus}>Create a trip</LinkButton>}
            copy="Add where you are going and when. During the trip, this page shows what is next."
            noun="trips"
            state="empty"
          />
        ) : null}

        {!loading && !error && trip && dashboard ? (
          <Columns
            aside={(
              <>
                {upcoming ? (
                  <Section note="Before you go" title="Still missing">
                    {tripMissing.length ? (
                      <Lines>{shownTripMissing.map((text) => <Line icon={CircleDashed} key={text} title={text} />)}</Lines>
                    ) : <Note>Every plan has a time and a place.</Note>}
                    {tripMissing.length > shownTripMissing.length ? (
                      <LinkButton href={`/trips/${trip.id}`} icon={ArrowRight} variant="quiet">{plural(tripMissing.length - shownTripMissing.length, "more detail")} on the trip</LinkButton>
                    ) : null}
                  </Section>
                ) : null}

                <Section note={plural(todayPlaces.length, "place")} title={upcoming ? "First day's places" : "Today's places"}>
                  {todayPlaces.length ? (
                    <>
                      <div className={styles.mapFrame}>
                        <GoogleTripMap compact onBack={() => undefined} places={todayPlaces} tripId={trip.id} />
                      </div>
                      <Lines>
                        {todayPlaces.map((place) => (
                          <Line
                            href={buildExternalMapUrl(process.env.NEXT_PUBLIC_GOOGLE_MAPS_EXTERNAL_URL, place) ?? undefined}
                            key={place.id}
                            leading={<PlaceTile category={place.kind} />}
                            meta={place.address}
                            title={place.name}
                          />
                        ))}
                      </Lines>
                      {/* Provider state and coordinates: there when wanted. */}
                      <Disclosure title="Map details">
                        <Facts>
                          <Fact label="Google map" value={mapProviderOn ? "On" : "Off: places open in Google Maps from the list"} wide />
                          {todayPlaces.map((place) => (
                            <Fact
                              key={place.id}
                              label={place.name}
                              value={place.coordinates ? `${place.coordinates[1].toFixed(4)}, ${place.coordinates[0].toFixed(4)}` : "Coordinates not set"}
                              wide
                            />
                          ))}
                        </Facts>
                      </Disclosure>
                    </>
                  ) : <Note>No located places {upcoming ? "on the first day" : "today"}.</Note>}
                  {weather?.status === "ready" ? (
                    <Note>
                      Weather updated {weather.fetched_at ? new Date(weather.fetched_at).toLocaleTimeString(DISPLAY_LOCALE, { hour: "2-digit", minute: "2-digit" }) : "recently"}
                      {" · "}
                      {weather.attribution.url ? <a href={weather.attribution.url} rel="noreferrer" target="_blank">{weather.attribution.name}</a> : weather.attribution.name}
                    </Note>
                  ) : null}
                </Section>
              </>
            )}
          >
            {nextItem ? (
              <NextUpCard eyebrow={upcoming ? "First up" : "Next up"} item={nextItem} now={now} tripId={trip.id} />
            ) : (
              <Note>
                {upcoming ? "Nothing is planned for the first day yet. Add the journey there or the first night's stay from the trip." : "Nothing else is planned on this trip."}
              </Note>
            )}

            <PlanDay note={plural(dashboard.today_items.length, "moment")} title={upcoming ? "First day" : "Today"}>
              {dashboard.today_items.length ? (
                <MomentList items={dashboard.today_items} nextId={nextItem?.id ?? null} now={now} tightGaps={tightGaps} tripId={trip.id} />
              ) : <Note>{upcoming ? "Nothing dated on the first day yet." : "Nothing else is dated today."}</Note>}
            </PlanDay>

            <Section title={upcoming ? "First night" : "Tonight"}>
              {lodging ? (
                <Lines>
                  <Line
                    leading={<TypeTile type="hotel" />}
                    meta={(
                      <>
                        {lodging.address || timelineLocation(lodging)}
                        {dashboard.current_lodging_check_out_at ? ` · Check-out ${checkOutLabel(dashboard.current_lodging_check_out_at)}` : ""}
                      </>
                    )}
                    title={lodging.location_name || lodging.plan_title || lodging.display_title}
                    to={`/trips/${trip.id}/timeline/${lodging.id}`}
                    trailing={<MapAction compact source={resolveMapSource(lodging)} />}
                  />
                </Lines>
              ) : <Note>{upcoming ? "No stay starts on the first day." : "No stay covers tonight."}</Note>}
            </Section>

            {!upcoming ? (
              <PlanDay
                action={<LinkButton href={`/trips/${trip.id}`} variant="quiet">{tomorrow.hidden ? `${plural(tomorrow.hidden, "more")} on the trip` : "Whole plan"}</LinkButton>}
                title="Tomorrow"
              >
                {tomorrow.shown.length ? (
                  <MomentList items={tomorrow.shown} nextId={nextItem?.id ?? null} now={now} tightGaps={tightGaps} tripId={trip.id} />
                ) : <Note>Nothing dated tomorrow.</Note>}
              </PlanDay>
            ) : null}
          </Columns>
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
