"use client";

import { Printer } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { DISPLAY_LOCALE, formatMoney } from "../../lib/formatters";
import { buildTimelineActionRows, buildTimelineWindowNote } from "../../lib/timeline-action-language";
import type { TimelineItem, TripMapDataResponse, TripOverviewResponse } from "../../types";
import { Button, Section, TypeTile } from "../kit";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { PageHeading } from "../layout/page-heading";
import { Shell } from "../layout/shell";
import { formatRequestError, RequestSurface } from "./common";
import { formatDayHeading, tripDateRange } from "./data";
import { calendarDay, dayCities, planDays, planNights } from "./plan-data";
import styles from "./print.module.css";

/** The plan on paper: every day with its times, places and references. */
export function Print({ tripId }: { tripId: string }) {
  const { authorizedRequest } = useAuth();
  const [overview, setOverview] = useState<TripOverviewResponse | null>(null);
  const [mapData, setMapData] = useState<TripMapDataResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [plan, places] = await Promise.all([
        authorizedRequest<TripOverviewResponse>(`/trips/${tripId}/overview/`),
        // Only for the city beside each day.
        authorizedRequest<TripMapDataResponse>(`/trips/${tripId}/map-data/`).catch(() => null),
      ]);
      setOverview(plan);
      setMapData(places);
    } catch (loadError) {
      setError(formatRequestError(loadError, "Unable to load this plan."));
    }
  }, [authorizedRequest, tripId]);

  useEffect(() => { void load(); }, [load]);

  const trip = overview?.trip ?? null;
  const { days, undated } = useMemo(
    () => planDays((overview?.items ?? []).filter((item) => item.status !== "cancelled"), trip?.start_date ?? null, trip?.end_date ?? null),
    [overview?.items, trip?.end_date, trip?.start_date],
  );
  const cities = useMemo(
    () => dayCities(days, planNights(overview?.items ?? []), (id) => mapData?.places.find((entry) => entry.place.id === id)?.place.effective_locality_name ?? null),
    [days, mapData, overview?.items],
  );
  const filled = days.filter((day) => day.entries.length);

  return (
    <AuthGuard>
      <Shell busy={!overview && !error} currentTrip={trip}>
        <PageHeading copy={trip ? [tripDateRange(trip), trip.description].filter(Boolean).join(" · ") : undefined} title={trip?.title ?? "Print the plan"}>
          <Button disabled={!overview} icon={Printer} onClick={() => window.print()}>Print</Button>
        </PageHeading>

        {error ? <RequestSurface error={error} noun="plan" onRetry={() => void load()} state="error" /> : null}

        {overview ? (
          <article className={styles.paper}>
            {filled.map((day) => (
              <Section key={day.key} note={cities.get(day.key)} title={formatDayHeading(day.key)}>
                <div>{day.entries.flatMap((entry) => entryItems(entry)).map((item) => <PrintedItem day={day.key} item={item} key={item.id} timeZone={overview.trip.timezone} />)}</div>
              </Section>
            ))}
            {undated.length ? (
              <Section title="No day yet">
                <div>{undated.flatMap((entry) => entryItems(entry)).map((item) => <PrintedItem day={null} item={item} key={item.id} timeZone={overview.trip.timezone} />)}</div>
              </Section>
            ) : null}
          </article>
        ) : null}
      </Shell>
    </AuthGuard>
  );
}

/** A flight is one entry on screen. On paper its landing keeps its own line. */
function entryItems(entry: { primary: TimelineItem; secondary?: TimelineItem | null }) {
  return entry.secondary && entry.secondary.id !== entry.primary.id ? [entry.primary, entry.secondary] : [entry.primary];
}

function PrintedItem({ item, day, timeZone }: { item: TimelineItem; day: string | null; timeZone: string }) {
  const zone = item.timezone ?? timeZone;
  // On its own day a time is enough. A landing the next morning says which.
  const at = (value: string) => new Intl.DateTimeFormat(DISPLAY_LOCALE, {
    ...(calendarDay(value, zone) === day ? {} : { weekday: "short" as const }), hour: "2-digit", minute: "2-digit", timeZone: zone,
  }).format(new Date(value));
  const times = buildTimelineActionRows(item, at);
  const window = buildTimelineWindowNote(item, at);
  const cost = formatMoney(item.cost_amount, item.cost_currency);
  const title = item.display_title || item.title;
  const facts = [item.location_name && !title.includes(item.location_name) ? item.location_name : null, item.provider_name, cost].filter(Boolean);
  return (
    <div className={styles.item}>
      <div className={styles.times}>
        {times.length ? times.map((row) => <p key={row.label}><strong>{row.value}</strong><span>{row.label}</span></p>) : <p><span>Any time</span></p>}
      </div>
      <TypeTile type={item.type} />
      <div className={styles.what}>
        <h3>{title}</h3>
        {facts.length ? <p>{facts.join(" · ")}</p> : null}
        {window ? <p>{window}</p> : null}
        {item.reference_code ? <p>Reference <strong>{item.reference_code}</strong></p> : null}
        {item.description ? <p>{item.description}</p> : null}
      </div>
    </div>
  );
}
