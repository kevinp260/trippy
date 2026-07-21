"use client";

import { ArrowLeft, CalendarDays, Clock3, MapPin, Printer, WalletCards } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import {
  buildPrimaryTimelineAction,
  buildTimelineActionRows,
  buildTimelineWindowNote,
} from "../../lib/timeline-action-language";
import { formatDate, formatDateTime, formatMoney } from "../../lib/formatters";
import type { TimelineItem, Trip, TripOverviewResponse, TripSummary } from "../../types";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { TrippyDetailSection, TrippyFact, TrippyFactGrid } from "./trippy-detail-components";
import { formatRequestError, TrippyPageHeading, TrippyRequestSurface } from "./trippy-integrated-common";
import styles from "./trippy-prototypes.module.css";
import { TrippyBadge, TrippyButton, TrippyLinkButton, TrippyShell } from "./trippy-ui";
import { TrippyTravelIcon } from "./trippy-travel-components";

function buildDateRange(trip: Trip) {
  if (!trip.start_date && !trip.end_date) return "Open dates";
  if (trip.start_date && trip.end_date) return `${formatDate(trip.start_date)} to ${formatDate(trip.end_date)}`;
  return formatDate(trip.start_date ?? trip.end_date);
}

function statusTone(status: TimelineItem["status"]): "neutral" | "info" | "success" | "warning" | "danger" {
  if (status === "completed") return "success";
  if (status === "cancelled") return "danger";
  if (status === "booked") return "info";
  return "neutral";
}

export function TrippyPrint({ tripId }: { tripId: string }) {
  const { authorizedRequest } = useAuth();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [summary, setSummary] = useState<TripSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPrintData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const overview = await authorizedRequest<TripOverviewResponse>(`/trips/${tripId}/overview/`);
      setTrip(overview.trip);
      setTimeline(overview.items);
      setSummary(overview.summary);
    } catch (loadError) {
      setError(formatRequestError(loadError, "Unable to load the print itinerary."));
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest, tripId]);

  useEffect(() => {
    void loadPrintData();
  }, [loadPrintData]);

  const nextAction = summary?.next_upcoming_item
    ? buildPrimaryTimelineAction(summary.next_upcoming_item, formatDateTime)
    : null;

  return (
    <AuthGuard>
      <TrippyShell currentTrip={trip}>
        <TrippyPageHeading
          actions={
            <div className={`${styles.headingActions} ${styles.v2PrintToolbar}`}>
              <TrippyLinkButton href={`/trips/${tripId}`} icon={ArrowLeft} variant="secondary">Trip</TrippyLinkButton>
              <TrippyButton icon={Printer} onClick={() => window.print()}>Print</TrippyButton>
            </div>
          }
          copy={trip?.description || "A clean print-friendly itinerary with the useful timings, locations, booking facts, and notes."}
          eyebrow="Trip itinerary"
          title={trip?.title ?? "Print itinerary"}
        />

        {loading ? <TrippyRequestSurface noun="itinerary" state="loading" /> : null}
        {!loading && error ? <TrippyRequestSurface error={error} noun="itinerary" onRetry={() => void loadPrintData()} state="error" /> : null}

        {!loading && !error && trip ? (
          <article className={styles.v2PrintLayout}>
            <TrippyDetailSection eyebrow="Summary" title="Trip frame">
              <TrippyFactGrid>
                <TrippyFact label="Dates" value={buildDateRange(trip)} />
                <TrippyFact label="Timeline items" value={summary?.totals.items ?? timeline.length} />
                <TrippyFact label="Location" value={trip.main_location || "Flexible"} />
                <TrippyFact label="Timezone" value={trip.timezone} />
              </TrippyFactGrid>
            </TrippyDetailSection>

            {summary?.next_upcoming_item ? (
              <section className={styles.v2PrintCallout}>
                <span className={styles.eyebrow}>Next up</span>
                <h2>{summary.next_upcoming_item.title}</h2>
                {nextAction ? <p>{nextAction.label} {nextAction.value}</p> : null}
              </section>
            ) : null}

            <section className={styles.v2PrintTimeline} aria-label="Printable timeline">
              {timeline.map((item) => {
                const actionRows = buildTimelineActionRows(item, formatDateTime);
                const hotelWindowNote = buildTimelineWindowNote(item, formatDateTime);
                const cost = formatMoney(item.cost_amount, item.cost_currency);

                return (
                  <article className={styles.v2PrintItem} key={item.id}>
                    <header className={styles.v2PrintItemHeader}>
                      <div className={styles.v2PrintTitleRow}>
                        <TrippyTravelIcon type={item.type} />
                        <div>
                          {actionRows.length ? (
                            <div className={styles.v2PrintActionStack}>
                              {actionRows.map((action) => (
                                <p className={styles.v2PrintActionRow} key={`${item.id}-${action.label}`}>
                                  <span>{action.label}</span>
                                  <strong>{action.value}</strong>
                                </p>
                              ))}
                            </div>
                          ) : (
                            <p className={styles.mutedCopy}>Time TBD</p>
                          )}
                          <h2>{item.display_title || item.title}</h2>
                          {item.placement_note ? <p className={styles.v2PrintWindowNote}>{item.placement_note}</p> : null}
                          {hotelWindowNote ? <p className={styles.v2PrintWindowNote}>{hotelWindowNote}</p> : null}
                        </div>
                      </div>
                      <div className={styles.detailBadges}>
                        <TrippyBadge>{item.type}</TrippyBadge>
                        <TrippyBadge tone={statusTone(item.status)}>{item.status}</TrippyBadge>
                      </div>
                    </header>

                    <div className={styles.v2PrintMetaGrid}>
                      {item.location_name ? <span><MapPin aria-hidden="true" size={14} /><strong>{item.location_name}</strong></span> : null}
                      {item.provider_name ? <span><CalendarDays aria-hidden="true" size={14} /><strong>{item.provider_name}</strong></span> : null}
                      {item.reference_code ? <span><Clock3 aria-hidden="true" size={14} /><strong>{item.reference_code}</strong></span> : null}
                      {cost ? <span><WalletCards aria-hidden="true" size={14} /><strong>{cost}</strong></span> : null}
                    </div>

                    {item.description ? <p className={styles.v2PrintNotes}>{item.description}</p> : null}
                  </article>
                );
              })}
            </section>
          </article>
        ) : null}
      </TrippyShell>
    </AuthGuard>
  );
}
