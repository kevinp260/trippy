"use client";

import { ArrowRight, CheckCircle2, CircleAlert, Clock3, MapPin, Ticket, TrainFront } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import type { GlobeResponse, GlobeTrip, TimelineItem, TripDashboardResponse, TripMapDataResponse, TripWeatherResponse } from "../../types";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { GoogleTripMap } from "./maps/google-trip-map";
import styles from "./styles.module.css";
import { timelineLocation, timelineTime, tripMapDataToPlaces, tripStatus } from "./data";
import { formatRequestError, PageHeading, RequestSurface } from "./common";
import { Badge, LinkButton, Shell } from "./ui";

function weatherLabel(code: number | null | undefined) {
  if (code === 0) return "Clear";
  if (code !== null && code !== undefined && code <= 3) return "Partly cloudy";
  if (code !== null && code !== undefined && code >= 51 && code <= 67) return "Rain";
  if (code !== null && code !== undefined && code >= 71 && code <= 77) return "Snow";
  if (code !== null && code !== undefined && code >= 95) return "Thunderstorms";
  return "Conditions available";
}

function chooseCurrentTrip(trips: GlobeTrip[]) {
  return trips.find((trip) => tripStatus(trip) === "Current")
    ?? trips.find((trip) => tripStatus(trip) === "Upcoming")
    ?? trips[0]
    ?? null;
}

function nextImportantItem(items: TimelineItem[], lodging: TimelineItem | null) {
  return items.find((item) => item.id !== lodging?.id && ["flight", "train", "bus", "event"].includes(item.type))
    ?? items.find((item) => item.id !== lodging?.id)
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
      const [dashboardResponse, weatherResponse, mapResponse] = await Promise.all([
        authorizedRequest<TripDashboardResponse>(`/trips/${selectedTrip.id}/dashboard/?timezone=${encodeURIComponent(selectedTrip.timezone)}`),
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
  const importantItem = dashboard ? nextImportantItem(dashboard.today_items, dashboard.current_lodging) : null;
  const contextLabel = weather?.location?.source.label || trip?.main_location || "your trip";

  return (
    <AuthGuard>
      <Shell currentTrip={trip}>
        {trip && dashboard ? (
          <PageHeading
            actions={weather?.status === "ready" && weather.current ? (
              <Badge tone="success">
                {Math.round(weather.current.temperature)}{weather.current.units.temperature} · {weatherLabel(weather.current.weather_code)}
              </Badge>
            ) : <Badge tone="neutral">Weather unavailable</Badge>}
            copy={`${dashboard.date} · ${dashboard.timezone}`}
            eyebrow={trip.title}
            title={`Today in ${contextLabel}`}
          />
        ) : null}

        {loading ? <RequestSurface noun="today's plans" state="loading" /> : null}
        {!loading && error ? (
          <RequestSurface error={error} noun="today's plans" onRetry={() => setReloadKey((value) => value + 1)} state="error" />
        ) : null}
        {!loading && !error && !trip ? <RequestSurface noun="trips" state="empty" /> : null}

        {!loading && !error && trip && dashboard ? (
          <>
            <section className={styles.todayLead}>
              <article className={styles.nextActionPanel}>
                <span className={styles.eyebrow}>Next up</span>
                {nextItem ? (
                  <>
                    <h2>{nextItem.be_there_at ? `Be there by ${timelineTime(nextItem)}` : nextItem.display_title}</h2>
                    <p>{nextItem.display_title} · {timelineLocation(nextItem)}</p>
                    <div className={styles.headingActions}>
                      {nextItem.primary_ticket_url ? <LinkButton href={nextItem.primary_ticket_url} icon={Ticket} rel="noreferrer" target="_blank" variant="secondary">Ticket</LinkButton> : null}
                      {nextItem.maps_url ? <LinkButton href={nextItem.maps_url} icon={MapPin} rel="noreferrer" target="_blank" variant="secondary">Map</LinkButton> : null}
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
                <span className={styles.eyebrow}>Current lodging</span>
                <h2>{dashboard.current_lodging?.display_title || "Not scheduled"}</h2>
                <p>{dashboard.current_lodging ? timelineLocation(dashboard.current_lodging) : "No lodging appears on today's timeline."}</p>
                <LinkButton href={`/trips/${trip.id}`} variant="tertiary">View trip <ArrowRight aria-hidden="true" size={15} /></LinkButton>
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
                <h2>{dashboard.today_items.length} items today</h2>
                <p>{dashboard.summary.tight_gap_warnings.length ? `${dashboard.summary.tight_gap_warnings.length} tight gap warning.` : "No tight gaps detected."}</p>
                <LinkButton href={`/trips/${trip.id}`} variant="tertiary">Full timeline <ArrowRight aria-hidden="true" size={15} /></LinkButton>
              </article>
            </section>

            <section className={styles.todayGrid}>
              <div className={styles.dayTimeline}>
                <div className={styles.sectionHeading}><div><span className={styles.eyebrow}>Local time</span><h2>Day timeline</h2></div><Badge tone="info">{contextLabel}</Badge></div>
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
                <div className={styles.sectionHeading}><div><span className={styles.eyebrow}>Keep in view</span><h2>Alerts</h2></div></div>
                {dashboard.summary.tight_gap_warnings.map((warning) => (
                  <article key={`${warning.item_id}-${warning.next_item_id}`}>
                    <span className={styles.reminderIcon}><Clock3 aria-hidden="true" size={19} /></span>
                    <div><strong>Tight gap</strong><p>{warning.text}</p></div>
                    <Badge tone="warning">{warning.minutes} min</Badge>
                  </article>
                ))}
                {dashboard.summary.missing_information.slice(0, 3).map((warning) => (
                  <article key={warning}>
                    <span className={styles.reminderIcon}><CircleAlert aria-hidden="true" size={19} /></span>
                    <div><strong>Missing detail</strong><p>{warning}</p></div>
                    <Badge>Plan</Badge>
                  </article>
                ))}
                {!dashboard.summary.tight_gap_warnings.length && !dashboard.summary.missing_information.length ? (
                  <article><span className={styles.reminderIcon}><CheckCircle2 aria-hidden="true" size={19} /></span><div><strong>No active alerts</strong><p>The saved schedule has no current warnings.</p></div><Badge tone="success">Ready</Badge></article>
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
