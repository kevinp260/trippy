"use client";

import { ArrowRight, ExternalLink } from "lucide-react";
import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";

import type { GlobeResponse, GlobeTrip, TimelineItem, TripDashboardResponse, TripMapDataResponse, TripWeatherResponse } from "../../types";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { GoogleTripMap } from "./maps/google-trip-map";
import { buildExternalMapUrl } from "./maps/map-data";
import styles from "./trip-mode.module.css";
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
  tripStatus,
} from "./data";
import { DISPLAY_LOCALE } from "../../lib/formatters";
import { formatRequestError, MapAction, PageHeading, RequestSurface, resolveMapSource } from "./common";
import { GapCue, MissingHint, TimeTag, timeCueClass } from "./cues";
import { NextUpCard } from "./next-up";
import { PlaceIcon, TravelIcon } from "./travel-components";
import { Badge, LinkButton, Shell } from "./ui";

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
 * One day's moments as rows, with the time cue on each, named hints for what
 * is missing, and a tight gap drawn where one follows. These used to sit in a
 * separate Alerts panel, away from the moment they were about.
 */
function MomentList({
  items,
  tripId,
  now,
  nextId,
  tightGaps,
}: {
  items: TimelineItem[];
  tripId: string;
  now: number;
  nextId: string | null;
  tightGaps: ReadonlyMap<string, number>;
}) {
  return (
    <ol className={styles.moments}>
      {items.map((item, index) => {
        const state = timeStateFor(item, now, nextId);
        const missing = missingDetailKeys(item);
        // A tight connection that is already behind you is nothing to act on.
        const following = items[index + 1];
        const gapAhead = following ? timeStateFor(following, now, nextId) !== "past" : true;
        const gap = gapAhead ? tightGaps.get(item.id) : undefined;
        return (
          <Fragment key={item.id}>
            <li>
              <Link className={`${styles.moment} ${timeCueClass(state)}`} href={`/trips/${tripId}/timeline/${item.id}`}>
                <time>{timelineTime(item)}</time>
                <TravelIcon size="compact" type={item.type} />
                <span className={styles.momentBody}>
                  <strong>{item.display_title}</strong>
                  <span>{timelineLocation(item)}</span>
                  {missing.length && state !== "past" ? (
                    <span className={styles.hintRow}>{missing.map((what) => <MissingHint key={what} what={what} />)}</span>
                  ) : null}
                </span>
                <span className={styles.momentTag}><TimeTag state={state} /></span>
              </Link>
            </li>
            {gap !== undefined ? <li className={styles.gapRow}><GapCue kind={gap < 0 ? "overlap" : "tight"} minutes={gap} /></li> : null}
          </Fragment>
        );
      })}
    </ol>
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
      // Before a trip starts, today has nothing on it; show its first day.
      const dashboardQuery = new URLSearchParams({ timezone: selectedTrip.timezone });
      if (tripStatus(selectedTrip) === "Upcoming" && selectedTrip.start_date) {
        dashboardQuery.set("date", selectedTrip.start_date);
      }
      const [dashboardResponse, weatherResponse, mapResponse] = await Promise.all([
        authorizedRequest<TripDashboardResponse>(`/trips/${selectedTrip.id}/dashboard/?${dashboardQuery.toString()}`),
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
        {!loading && !error && !trip ? <RequestSurface noun="trips" state="empty" /> : null}

        {!loading && !error && trip && dashboard ? (
          <div className={styles.todayLayout}>
            <div className={styles.todayMain}>
              {nextItem ? (
                <NextUpCard eyebrow={upcoming ? "First up" : "Next up"} item={nextItem} now={now} tripId={trip.id} />
              ) : (
                <p className={styles.empty}>
                  {upcoming ? "Nothing is planned for the first day yet. Add the journey there or the first night's stay from the trip." : "Nothing else is planned on this trip."}
                </p>
              )}

              <section className={styles.block} aria-labelledby="tonight-heading">
                <div className={styles.blockHeading}><h2 id="tonight-heading">{upcoming ? "First night" : "Tonight"}</h2></div>
                {lodging ? (
                  <article className={styles.stay}>
                    <TravelIcon type="hotel" />
                    <div>
                      <strong>{lodging.location_name || lodging.plan_title || lodging.display_title}</strong>
                      <p>{lodging.address || timelineLocation(lodging)}</p>
                      {dashboard.current_lodging_check_out_at ? <p>Check-out {checkOutLabel(dashboard.current_lodging_check_out_at)}</p> : null}
                    </div>
                    <div className={styles.stayActions}>
                      <MapAction compact source={resolveMapSource(lodging)} />
                      <LinkButton href={`/trips/${trip.id}/timeline/${lodging.id}`} variant="tertiary">Stay details <ArrowRight aria-hidden="true" size={15} /></LinkButton>
                    </div>
                  </article>
                ) : (
                  <p className={styles.empty}>{upcoming ? "No stay starts on the first day." : "No stay covers tonight."}</p>
                )}
              </section>

              <section className={styles.block} aria-labelledby="today-heading">
                <div className={styles.blockHeading}>
                  <h2 id="today-heading">{upcoming ? "First day" : "Today"}</h2>
                  <span>{plural(dashboard.today_items.length, "moment")}</span>
                </div>
                {dashboard.today_items.length ? (
                  <MomentList items={dashboard.today_items} nextId={nextItem?.id ?? null} now={now} tightGaps={tightGaps} tripId={trip.id} />
                ) : (
                  <p className={styles.empty}>{upcoming ? "Nothing dated on the first day yet." : "Nothing else is dated today."}</p>
                )}
              </section>

              {!upcoming ? (
                <section className={styles.block} aria-labelledby="tomorrow-heading">
                  <div className={styles.blockHeading}>
                    <h2 id="tomorrow-heading">Tomorrow</h2>
                    <Link href={`/trips/${trip.id}`}>{tomorrow.hidden ? `${plural(tomorrow.hidden, "more")} on the trip` : "Full timeline"}</Link>
                  </div>
                  {tomorrow.shown.length ? (
                    <MomentList items={tomorrow.shown} nextId={nextItem?.id ?? null} now={now} tightGaps={tightGaps} tripId={trip.id} />
                  ) : (
                    <p className={styles.empty}>Nothing dated tomorrow.</p>
                  )}
                </section>
              ) : null}
            </div>

            <aside className={styles.todayAside}>
              {upcoming ? (
                <section className={styles.block} aria-labelledby="missing-heading">
                  <div className={styles.blockHeading}>
                    <h2 id="missing-heading">Still missing</h2>
                    <span>Before you go</span>
                  </div>
                  {tripMissing.length ? (
                    <ul className={styles.missingList}>
                      {shownTripMissing.map((text) => <li key={text}>{text}</li>)}
                    </ul>
                  ) : <p className={styles.empty}>Every plan has a time and a place.</p>}
                  {tripMissing.length > shownTripMissing.length ? (
                    <LinkButton href={`/trips/${trip.id}`} variant="tertiary">{plural(tripMissing.length - shownTripMissing.length, "more detail")} on the trip <ArrowRight aria-hidden="true" size={15} /></LinkButton>
                  ) : null}
                </section>
              ) : null}

              <section className={styles.block} aria-labelledby="places-heading">
                <div className={styles.blockHeading}>
                  <h2 id="places-heading">{upcoming ? "First day's places" : "Today's places"}</h2>
                  <span>{plural(todayPlaces.length, "place")}</span>
                </div>
                {todayPlaces.length ? (
                  <>
                    <div className={styles.mapFrame}>
                      <GoogleTripMap compact onBack={() => undefined} places={todayPlaces} tripId={trip.id} />
                    </div>
                    <ul className={styles.placeList}>
                      {todayPlaces.map((place) => {
                        const href = buildExternalMapUrl(process.env.NEXT_PUBLIC_GOOGLE_MAPS_EXTERNAL_URL, place);
                        return (
                          <li key={place.id}>
                            <PlaceIcon category={place.kind} size="compact" />
                            <span><strong>{place.name}</strong><small>{place.address}</small></span>
                            {href ? <a aria-label={`Open ${place.name} in Google Maps`} href={href} rel="noreferrer" target="_blank"><ExternalLink aria-hidden="true" size={16} /></a> : null}
                          </li>
                        );
                      })}
                    </ul>
                    {/* Provider state and coordinates: there when wanted, folded
                        away otherwise. Moved from the map's own side panel. */}
                    <details className={styles.mapDetails}>
                      <summary>Map details</summary>
                      <dl>
                        <dt>Google map</dt>
                        <dd>{mapProviderOn ? "On" : "Off: places open in Google Maps from the list"}</dd>
                        {todayPlaces.map((place) => (
                          <Fragment key={place.id}>
                            <dt>{place.name}</dt>
                            <dd>{place.coordinates ? `${place.coordinates[1].toFixed(4)}, ${place.coordinates[0].toFixed(4)}` : "Coordinates not set"}</dd>
                          </Fragment>
                        ))}
                      </dl>
                    </details>
                  </>
                ) : (
                  <p className={styles.empty}>No located places {upcoming ? "on the first day" : "today"}.</p>
                )}
                {weather?.status === "ready" ? (
                  <p className={styles.attribution}>Weather updated {weather.fetched_at ? new Date(weather.fetched_at).toLocaleTimeString(DISPLAY_LOCALE, { hour: "2-digit", minute: "2-digit" }) : "recently"} · {weather.attribution.url ? <a href={weather.attribution.url} rel="noreferrer" target="_blank">{weather.attribution.name}</a> : weather.attribution.name}</p>
                ) : null}
              </section>
            </aside>
          </div>
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
