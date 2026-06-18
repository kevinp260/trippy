"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

import { AuthGuard } from "../../../../components/layout/auth-guard";
import { useAuth } from "../../../../components/layout/auth-provider";
import { FormMessage } from "../../../../components/ui/form-message";
import { LoadingCard } from "../../../../components/ui/loading-card";
import {
  buildPrimaryTimelineAction,
  buildTimelineActionRows,
  buildTimelineWindowNote,
} from "../../../../lib/timeline-action-language";
import { StatusBadge } from "../../../../components/ui/status-badge";
import { formatDate, formatDateTime, formatMoney } from "../../../../lib/formatters";
import type { TimelineItem, Trip, TripOverviewResponse, TripSummary } from "../../../../types";

function buildDateRange(trip: Trip) {
  if (!trip.start_date && !trip.end_date) {
    return "Open dates";
  }
  if (trip.start_date && trip.end_date) {
    return `${formatDate(trip.start_date)} to ${formatDate(trip.end_date)}`;
  }
  return formatDate(trip.start_date ?? trip.end_date);
}

export default function TripPrintPage() {
  const params = useParams<{ tripId: string }>();
  const { authorizedRequest } = useAuth();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [summary, setSummary] = useState<TripSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadPrintData() {
      setLoading(true);
      setError(null);
      try {
        const overview = await authorizedRequest<TripOverviewResponse>(
          `/trips/${params.tripId}/overview/`,
        );

        if (!cancelled) {
          setTrip(overview.trip);
          setTimeline(overview.items);
          setSummary(overview.summary);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "Unable to load the print itinerary.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadPrintData();
    return () => {
      cancelled = true;
    };
  }, [authorizedRequest, params.tripId]);

  return (
    <AuthGuard>
      <div className="page-shell print-page-shell">
        <div className="print-toolbar">
          <Link className="button button-secondary" href={`/trips/${params.tripId}`}>
            Back to trip
          </Link>
          <button className="button button-primary" onClick={() => window.print()} type="button">
            Print now
          </button>
        </div>

        {loading ? <LoadingCard message="Preparing itinerary..." /> : null}
        {error ? <FormMessage>{error}</FormMessage> : null}

        {!loading && !error && trip ? (
          <article className="print-layout">
            <header className="print-header">
              <div>
                <p className="eyebrow">Trip itinerary</p>
                <h1>{trip.title}</h1>
                <p className="muted-copy">
                  {trip.description || "A clean print-friendly view of the current plan."}
                </p>
              </div>
              <div className="print-summary-row">
                <div className="print-summary-card">
                  <span>Dates</span>
                  <strong>{buildDateRange(trip)}</strong>
                </div>
                <div className="print-summary-card">
                  <span>Items</span>
                  <strong>{summary?.totals.items ?? timeline.length}</strong>
                </div>
                <div className="print-summary-card">
                  <span>Location</span>
                  <strong>{trip.main_location || "Flexible"}</strong>
                </div>
              </div>
            </header>

            {summary?.next_upcoming_item ? (
              <section className="print-callout">
                {(() => {
                  const nextAction = buildPrimaryTimelineAction(
                    summary.next_upcoming_item,
                    formatDateTime,
                  );

                  return (
                    <>
                      <strong>Next up</strong>
                      <p>
                        {summary.next_upcoming_item.title}
                        {nextAction ? ` · ${nextAction.label} ${nextAction.value}` : ""}
                      </p>
                    </>
                  );
                })()}
              </section>
            ) : null}

            <section className="print-list">
              {timeline.map((item) => (
                <article className="print-item" key={item.id}>
                  {(() => {
                    const actionRows = buildTimelineActionRows(item, formatDateTime);
                    const hotelWindowNote = buildTimelineWindowNote(item, formatDateTime);

                    return (
                      <>
                        <div className="print-item-head">
                          <div>
                            {actionRows.length ? (
                              <div className="print-action-stack">
                                {actionRows.map((action) => (
                                  <p className={`print-action-row ${action.toneClass}`} key={`${item.id}-${action.label}`}>
                                    <span className={`print-action-label ${action.toneClass}`}>{action.label}</span>
                                    <span className={`print-action-value ${action.toneClass}`}>{action.value}</span>
                                  </p>
                                ))}
                              </div>
                            ) : (
                              <p className="timeline-time">TBD</p>
                            )}
                            <h2>{item.display_title || item.title}</h2>
                            {item.placement_note ? <p className="print-window-note">{item.placement_note}</p> : null}
                            {hotelWindowNote ? <p className="print-window-note">{hotelWindowNote}</p> : null}
                          </div>
                          <div className="badge-row">
                            <StatusBadge tone="neutral">{item.type}</StatusBadge>
                            <StatusBadge
                              tone={
                                item.status === "completed"
                                  ? "success"
                                  : item.status === "cancelled"
                                    ? "danger"
                                    : "accent"
                              }
                            >
                              {item.status}
                            </StatusBadge>
                          </div>
                        </div>

                        <div className="print-meta-grid">
                          {item.location_name ? (
                            <div>
                              <span>Location</span>
                              <strong>{item.location_name}</strong>
                            </div>
                          ) : null}
                          {item.provider_name ? (
                            <div>
                              <span>Provider</span>
                              <strong>{item.provider_name}</strong>
                            </div>
                          ) : null}
                          {item.reference_code ? (
                            <div>
                              <span>Reference</span>
                              <strong>{item.reference_code}</strong>
                            </div>
                          ) : null}
                          {formatMoney(item.cost_amount, item.cost_currency) ? (
                            <div>
                              <span>Cost</span>
                              <strong>{formatMoney(item.cost_amount, item.cost_currency)}</strong>
                            </div>
                          ) : null}
                        </div>

                        {item.description ? <p className="timeline-notes">{item.description}</p> : null}
                      </>
                    );
                  })()}
                </article>
              ))}
            </section>
          </article>
        ) : null}
      </div>
    </AuthGuard>
  );
}
