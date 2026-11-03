"use client";

import { ArrowRight, CheckCircle2, CircleAlert, Clock3, MapPin, Ticket, TrainFront } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import type { GlobeResponse, GlobeTrip, TimelineItem, TripDashboardResponse, TripMapDataResponse, TripWeatherResponse } from "../../types";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { GoogleTripMap } from "./maps/google-trip-map";
import styles from "./styles.module.css";
import { chooseCurrentTrip, daysUntil, formatDayHeading, localDateKey, timelineLocation, timelineTime, tripMapDataToPlaces, tripStatus } from "./data";
import { DISPLAY_LOCALE } from "../../lib/formatters";
import { formatRequestError, MapAction, PageHeading, RequestSurface, resolveMapSource } from "./common";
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

function nextImportantItem(items: TimelineItem[], skip: Array<TimelineItem | null | undefined>) {
  const skipped = new Set(skip.filter(Boolean).map((item) => item!.id));
  return items.find((item) => !skipped.has(item.id) && ["flight", "train", "bus", "event"].includes(item.type))
    ?? items.find((item) => !skipped.has(item.id))
    ?? null;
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

  const mapPlaces = useMemo(() => mapData ? tripMapDataToPlaces(mapData) : [], [mapData]);
  const nextItem = dashboard?.summary.next_upcoming_item
    ? dashboard.today_items.find((item) => item.id === dashboard.summary.next_upcoming_item?.id) ?? null
    : null;
  const contextLabel = weather?.location?.source.label || trip?.main_location || "your trip";
  const upcoming = Boolean(trip && trip.start_date && tripStatus(trip) === "Upcoming");
  const daysAway = upcoming && trip?.start_date ? daysUntil(trip.start_date, localDateKey()) : 0;
  const destination = trip?.main_location || trip?.title || "Your trip";
  const lodging = dashboard?.current_lodging ?? null;
  const lodgingMap = resolveMapSource(lodging);
  // Before the trip the lead panel already shows the first item; don't repeat it.
  const importantItem = dashboard
    ? nextImportantItem(dashboard.today_items, [lodging, upcoming ? dashboard.today_items[0] : null])
    : null;
  // Before a trip, "what's still missing" is the trip's whole list: nothing is
  // today yet. During it, only what touches today and tomorrow.
  const tightGaps = dashboard
    ? (upcoming ? dashboard.summary.tight_gap_warnings : dashboard.alerts.tight_gap_warnings)
    : [];
  const missingDetails = dashboard
    ? (upcoming ? dashboard.summary.missing_information : dashboard.alerts.missing_information.map((warning) => warning.text))
    : [];
  const shownMissing = missingDetails.slice(0, upcoming ? 5 : 3);
  const headingCopy = (() => {
    if (!dashboard) return "";
    if (upcoming) return `Starts ${formatDayHeading(dashboard.date)}`;
    const zone = browserTimeZone();
    const day = formatDayHeading(dashboard.date);
    return zone && zone !== dashboard.timezone ? `${day} · ${zoneCity(dashboard.timezone)} time` : day;
  })();

  return (
    <AuthGuard>
      <Shell busy={loading} currentTrip={trip}>
        {trip && dashboard ? (
          <PageHeading
            status={weather?.status === "ready" && weather.current ? (
              <Badge tone="success">
                {Math.round(weather.current.temperature)}{weather.current.units.temperature} · {weatherLabel(weather.current.weather_code)}
              </Badge>
            ) : <Badge tone="neutral">Weather unavailable</Badge>}
            copy={headingCopy}
            eyebrow={trip.title}
            title={upcoming ? `${destination} ${countdownLabel(daysAway)}` : `Today in ${contextLabel}`}
          />
        ) : null}

        {!loading && error ? (
          <RequestSurface error={error} noun="today's plans" onRetry={() => setReloadKey((value) => value + 1)} state="error" />
        ) : null}
        {!loading && !error && !trip ? <RequestSurface noun="trips" state="empty" /> : null}

        {!loading && !error && trip && dashboard ? (
          <>
            <section className={styles.todayLead}>
              <article className={styles.nextActionPanel}>
                <span className={styles.eyebrow}>{upcoming ? "First up" : "Next up"}</span>
                {upcoming && dashboard.today_items[0] ? (
                  <>
                    <h2>{dashboard.today_items[0].display_title}</h2>
                    <p>{timelineTime(dashboard.today_items[0])} · {timelineLocation(dashboard.today_items[0])}</p>
                    <div className={styles.headingActions}>
                      <MapAction source={resolveMapSource(dashboard.today_items[0])} />
                    </div>
                  </>
                ) : upcoming ? (
                  <><h2>Nothing planned for the first day</h2><p>Add the journey there or the first night&apos;s stay from the trip.</p></>
                ) : nextItem ? (
                  <>
                    <h2>{nextItem.be_there_at ? `Be there by ${timelineTime(nextItem)}` : nextItem.display_title}</h2>
                    <p>{nextItem.display_title} · {timelineLocation(nextItem)}</p>
                    <div className={styles.headingActions}>
                      {nextItem.primary_ticket_url ? <LinkButton href={nextItem.primary_ticket_url} icon={Ticket} rel="noreferrer" target="_blank" variant="secondary">Ticket</LinkButton> : null}
                      <MapAction source={nextItem} />
                    </div>
                  </>
                ) : (
                  <><h2>No timed action ahead</h2><p>Review the day timeline for flexible plans.</p></>
                )}
              </article>
              {mapPlaces.length ? (
                <div className={styles.integratedMapCompact}>
                  <GoogleTripMap onBack={() => { window.location.href = "/globe"; }} places={mapPlaces} tripId={trip.id} />
                </div>
              ) : <RequestSurface noun="located trip places" state="empty" />}
            </section>

            <section className={styles.currentCards}>
              <article>
                <span className={styles.currentIcon}><MapPin aria-hidden="true" size={19} /></span>
                <span className={styles.eyebrow}>{upcoming ? "First night" : "Current lodging"}</span>
                <h2>{lodging ? lodging.location_name || lodging.plan_title || lodging.display_title : "No stay booked"}</h2>
                <p>
                  {lodging ? lodging.address || timelineLocation(lodging) : upcoming ? "No stay starts on the first day." : "No stay covers tonight."}
                  {lodging && dashboard.current_lodging_check_out_at ? <><br />Check-out {checkOutLabel(dashboard.current_lodging_check_out_at)}</> : null}
                </p>
                <div className={styles.currentCardActions}>
                  {lodging ? <MapAction compact source={lodgingMap} /> : null}
                  <LinkButton href={lodging ? `/trips/${trip.id}/timeline/${lodging.id}` : `/trips/${trip.id}`} variant="tertiary">{lodging ? "Stay details" : "View trip"} <ArrowRight aria-hidden="true" size={15} /></LinkButton>
                </div>
              </article>
              <article>
                <span className={styles.currentIcon}><TrainFront aria-hidden="true" size={19} /></span>
                <span className={styles.eyebrow}>Important later</span>
                <h2>{importantItem?.display_title || "No later transport"}</h2>
                <p>{importantItem ? `${timelineTime(importantItem)} · ${timelineLocation(importantItem)}` : "Nothing else is timed today."}</p>
                {importantItem?.primary_ticket_url ? <LinkButton href={importantItem.primary_ticket_url} rel="noreferrer" target="_blank" variant="tertiary">Open ticket <ArrowRight aria-hidden="true" size={15} /></LinkButton> : null}
              </article>
              <article>
                <span className={styles.currentIcon}><Clock3 aria-hidden="true" size={19} /></span>
                <span className={styles.eyebrow}>Schedule</span>
                <h2>{plural(dashboard.today_items.length, "item")} {upcoming ? "on day one" : "today"}</h2>
                <p>{tightGaps.length ? `${plural(tightGaps.length, "tight gap")}${upcoming ? " on the trip" : " today or tomorrow"}.` : "No tight gaps."}</p>
                <LinkButton href={`/trips/${trip.id}`} variant="tertiary">Full timeline <ArrowRight aria-hidden="true" size={15} /></LinkButton>
              </article>
            </section>

            <section className={styles.todayGrid}>
              <div className={styles.dayTimeline}>
                <div className={styles.sectionHeading}><div><span className={styles.eyebrow}>{upcoming ? formatDayHeading(dashboard.date) : "Local time"}</span><h2>{upcoming ? "First day" : "Day timeline"}</h2></div><Badge tone="info">{upcoming ? destination : contextLabel}</Badge></div>
                {dashboard.today_items.length ? dashboard.today_items.map((item) => {
                  const isNext = item.id === dashboard.summary.next_upcoming_item?.id;
                  return (
                    <div className={`${styles.dayRow} ${isNext ? styles.dayRowNow : ""}`} key={item.id}>
                      <time>{timelineTime(item)}</time>
                      <span className={styles.dayDot}>{item.status === "completed" ? <CheckCircle2 aria-hidden="true" size={16} /> : null}</span>
                      <div><strong>{item.display_title}</strong><span>{timelineLocation(item)}</span></div>
                      <Badge tone={isNext ? "warning" : item.status === "completed" ? "success" : "neutral"}>{isNext ? "Next" : item.status}</Badge>
                    </div>
                  );
                }) : <RequestSurface noun="plans for today" state="empty" />}
              </div>

              <aside className={styles.reminders}>
                <div className={styles.sectionHeading}><div><span className={styles.eyebrow}>{upcoming ? "Before you go" : "Today and tomorrow"}</span><h2>{upcoming ? "Still missing" : "Alerts"}</h2></div></div>
                {tightGaps.map((warning) => (
                  <article key={`${warning.item_id}-${warning.next_item_id}`}>
                    <span className={styles.reminderIcon}><Clock3 aria-hidden="true" size={19} /></span>
                    <div><strong>Tight gap</strong><p>{warning.text}</p></div>
                    <Badge tone="warning">{warning.minutes} min</Badge>
                  </article>
                ))}
                {shownMissing.map((warning) => (
                  <article key={warning}>
                    <span className={styles.reminderIcon}><CircleAlert aria-hidden="true" size={19} /></span>
                    <div><strong>Missing detail</strong><p>{warning}</p></div>
                    <Badge>Plan</Badge>
                  </article>
                ))}
                {missingDetails.length > shownMissing.length ? (
                  <LinkButton href={`/trips/${trip.id}`} variant="tertiary">{plural(missingDetails.length - shownMissing.length, "more detail")} on the trip <ArrowRight aria-hidden="true" size={15} /></LinkButton>
                ) : null}
                {!tightGaps.length && !missingDetails.length ? (
                  <article><span className={styles.reminderIcon}><CheckCircle2 aria-hidden="true" size={19} /></span><div><strong>{upcoming ? "Nothing missing" : "No alerts"}</strong><p>{upcoming ? "Every plan has a time and a place." : "Nothing today or tomorrow needs attention."}</p></div><Badge tone="success">Ready</Badge></article>
                ) : null}
                {weather?.status === "ready" ? (
                  <p className={styles.weatherAttribution}>Updated {weather.fetched_at ? new Date(weather.fetched_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "recently"} · {weather.attribution.url ? <a href={weather.attribution.url} rel="noreferrer" target="_blank">{weather.attribution.name}</a> : weather.attribution.name}</p>
                ) : null}
              </aside>
            </section>
          </>
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
