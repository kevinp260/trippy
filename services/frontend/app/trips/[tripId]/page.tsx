"use client";

import { Ellipsis, Funnel, Plus } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useRef, useState } from "react";

import { Field, SearchInput, SelectInput } from "../../../components/forms/field-controls";
import { AuthGuard } from "../../../components/layout/auth-guard";
import { AppShell } from "../../../components/layout/app-shell";
import { useAuth } from "../../../components/layout/auth-provider";
import {
  orderedTimelineTypes,
  timelineStatusIcons,
  timelineStatusLabels,
  timelineTypeIcons,
  timelineTypeLabels,
} from "../../../components/timeline/timeline-meta";
import { KnownPlacesStrip } from "../../../components/timeline/known-places-strip";
import { TimelineList } from "../../../components/timeline/timeline-list";
import { EmptyState } from "../../../components/ui/empty-state";
import { FormMessage } from "../../../components/ui/form-message";
import { LoadingCard } from "../../../components/ui/loading-card";
import { formatDate, formatDateTime } from "../../../lib/formatters";
import { buildPrimaryTimelineAction } from "../../../lib/timeline-action-language";
import type {
  TimelineItem,
  TimelineResponse,
  Trip,
  TripOverviewResponse,
  TripSummary,
} from "../../../types";

function buildDateRange(trip: Trip) {
  if (!trip.start_date && !trip.end_date) {
    return "Open dates";
  }
  if (trip.start_date && trip.end_date) {
    return `${formatDate(trip.start_date)} to ${formatDate(trip.end_date)}`;
  }
  return formatDate(trip.start_date ?? trip.end_date);
}

export default function TripDetailPage() {
  const params = useParams<{ tripId: string }>();
  const router = useRouter();
  const { authorizedRequest } = useAuth();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [summary, setSummary] = useState<TripSummary | null>(null);
  const [tripLoading, setTripLoading] = useState(true);
  const [timelineLoading, setTimelineLoading] = useState(true);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [timelineError, setTimelineError] = useState<string | null>(null);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [reorderSaving, setReorderSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [viewMode, setViewMode] = useState<"chronological" | "manual">("chronological");
  const [actionsOpen, setActionsOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [highlightedItemId, setHighlightedItemId] = useState<string | null>(null);
  const deferredSearch = useDeferredValue(search);
  const overviewTimelineAvailable = useRef(false);

  useEffect(() => {
    let cancelled = false;

    async function loadOverview() {
      setTripLoading(true);
      setTimelineLoading(true);
      setMetaError(null);
      overviewTimelineAvailable.current = false;
      try {
        const overview = await authorizedRequest<TripOverviewResponse>(
          `/trips/${params.tripId}/overview/`,
        );

        if (!cancelled) {
          setTrip(overview.trip);
          setSummary(overview.summary);
          setTimeline(overview.items);
          overviewTimelineAvailable.current = true;
        }
      } catch (loadError) {
        if (!cancelled) {
          setMetaError(loadError instanceof Error ? loadError.message : "Unable to load the trip.");
        }
      } finally {
        if (!cancelled) {
          setTripLoading(false);
          setTimelineLoading(false);
        }
      }
    }

    void loadOverview();
    return () => {
      cancelled = true;
    };
  }, [authorizedRequest, params.tripId]);

  useEffect(() => {
    if (tripLoading || metaError || !trip) {
      return;
    }

    let cancelled = false;
    const usingDefaultTimeline =
      !deferredSearch.trim() &&
      typeFilter === "all" &&
      statusFilter === "all" &&
      viewMode === "chronological";

    if (usingDefaultTimeline && overviewTimelineAvailable.current) {
      overviewTimelineAvailable.current = false;
      return;
    }

    async function loadTimeline() {
      setTimelineLoading(true);
      setTimelineError(null);
      try {
        const query = new URLSearchParams();
        const normalizedSearch = deferredSearch.trim();

        if (normalizedSearch) {
          query.set("q", normalizedSearch);
        }
        if (typeFilter !== "all") {
          query.set("type", typeFilter);
        }
        if (statusFilter !== "all") {
          query.set("status", statusFilter);
        }
        query.set("view", viewMode);

        const response = await authorizedRequest<TimelineResponse>(
          `/trips/${params.tripId}/timeline/?${query.toString()}`,
        );

        if (!cancelled) {
          setTimeline(response.items);
        }
      } catch (loadError) {
        if (!cancelled) {
          setTimelineError(
            loadError instanceof Error ? loadError.message : "Unable to load the timeline.",
          );
        }
      } finally {
        if (!cancelled) {
          setTimelineLoading(false);
        }
      }
    }

    void loadTimeline();
    return () => {
      cancelled = true;
    };
  }, [
    authorizedRequest,
    deferredSearch,
    metaError,
    params.tripId,
    statusFilter,
    trip,
    tripLoading,
    typeFilter,
    viewMode,
  ]);

  useEffect(() => {
    if (!trip) {
      return;
    }

    router.prefetch(`/trips/${params.tripId}/edit`);
    router.prefetch(`/trips/${params.tripId}/print`);
    router.prefetch(`/trips/${params.tripId}/timeline/new`);
    if (trip.is_owner) {
      router.prefetch(`/trips/${params.tripId}/sharing`);
    }
  }, [params.tripId, router, trip]);

  useEffect(() => {
    if (!timeline.length) {
      return;
    }

    timeline.slice(0, 12).forEach((item) => {
      router.prefetch(`/trips/${params.tripId}/timeline/${item.id}`);
    });
  }, [params.tripId, router, timeline]);

  const canEdit = trip ? trip.access_role !== "reader" : false;
  const hasActiveFilters = Boolean(deferredSearch.trim() || typeFilter !== "all" || statusFilter !== "all");
  const activeFilterCount = [typeFilter !== "all", statusFilter !== "all", viewMode !== "chronological"].filter(Boolean).length;

  async function downloadCalendar() {
    setCalendarLoading(true);
    setCalendarError(null);

    try {
      const response = await fetch(`/api/proxy/trips/${params.tripId}/calendar/`);

      if (!response.ok) {
        throw new Error("Unable to export this trip calendar.");
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${trip?.title ?? "tripline-trip"}.ics`;
      link.click();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      setCalendarError(error instanceof Error ? error.message : "Unable to export this trip calendar.");
    } finally {
      setCalendarLoading(false);
    }
  }

  async function handleReorder(nextIds: string[]) {
    setReorderSaving(true);
    setTimelineError(null);
    try {
      const response = await authorizedRequest<TimelineResponse>(
        `/trips/${params.tripId}/timeline/reorder/`,
        {
          method: "POST",
          body: JSON.stringify({ item_ids: nextIds }),
        },
      );
      setTimeline(response.items);
      return true;
    } catch (error) {
      setTimelineError(error instanceof Error ? error.message : "Unable to save the new item order.");
      setTimeline((current) => [...current]);
      return false;
    } finally {
      setReorderSaving(false);
    }
  }

  function jumpToTimelineItem(itemId: string) {
    setHighlightedItemId(itemId);
    window.setTimeout(() => {
      const target = document.getElementById(`timeline-item-${itemId}`);
      target?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 20);
    window.setTimeout(() => setHighlightedItemId((current) => (current === itemId ? null : current)), 2200);
  }

  function openTimelineItemDetail(itemId: string) {
    router.push(`/trips/${params.tripId}/timeline/${itemId}`);
  }

  function handleTimelineItemPatched(updatedItem: TimelineItem) {
    setTimeline((current) =>
      current.map((entry) => (entry.id === updatedItem.id ? updatedItem : entry)),
    );
  }

  return (
    <AuthGuard>
      <AppShell
        title={trip?.title ?? "Trip timeline"}
        action={
          trip ? (
            <div className="page-action-row">
              {canEdit ? (
                <Link className="button button-primary" href={`/trips/${params.tripId}/timeline/new`}>
                  <Plus size={16} />
                  <span className="button-mobile-label">Add timeline item</span>
                </Link>
              ) : null}
              <div className="inline-menu">
                <button
                  aria-expanded={actionsOpen}
                  className="button button-secondary"
                  onClick={() => setActionsOpen((current) => !current)}
                  type="button"
                >
                  <Ellipsis size={16} />
                  <span className="button-mobile-label">Actions</span>
                </button>
                {actionsOpen ? (
                  <div className="inline-menu-panel">
                    <button
                      className="inline-menu-item"
                      disabled={calendarLoading}
                      onClick={() => {
                        setActionsOpen(false);
                        void downloadCalendar();
                      }}
                      type="button"
                    >
                      {calendarLoading ? "Exporting..." : "Export calendar"}
                    </button>
                    <Link className="inline-menu-item" href={`/trips/${params.tripId}/print`} onClick={() => setActionsOpen(false)}>
                      Print itinerary
                    </Link>
                    <Link className="inline-menu-item" href={`/trips/${params.tripId}/edit`} onClick={() => setActionsOpen(false)}>
                      Trip details
                    </Link>
                    {trip.is_owner ? (
                      <Link className="inline-menu-item" href={`/trips/${params.tripId}/sharing`} onClick={() => setActionsOpen(false)}>
                        Sharing
                      </Link>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          ) : undefined
        }
      >
        {tripLoading ? <LoadingCard message="Loading trip timeline..." /> : null}
        {metaError ? <FormMessage>{metaError}</FormMessage> : null}
        {calendarError ? <FormMessage>{calendarError}</FormMessage> : null}

        {!tripLoading && !metaError && trip ? (
          <>
            <section className="trip-overview-grid">
              {summary ? (
                <div className="surface-card trip-summary-panel">
                  <div className="trip-summary-inline">
                    <span className="summary-chip summary-chip-full">
                      <span>Dates</span>
                      <strong>{buildDateRange(trip)}</strong>
                    </span>
                    <span className="summary-chip">
                      <span>Items</span>
                      <strong>{summary.totals.items}</strong>
                    </span>
                    <span className="summary-chip">
                      <span>Location</span>
                      <strong>{trip.main_location || "Flexible"}</strong>
                    </span>
                    {summary.next_upcoming_item ? (
                      <button
                        className="summary-chip summary-chip-accent summary-chip-wide summary-chip-button"
                        type="button"
                        onClick={() => jumpToTimelineItem(summary.next_upcoming_item!.id)}
                      >
                        <span>Next</span>
                        <strong>
                          {summary.next_upcoming_item.title}
                          {(() => {
                            const nextAction = buildPrimaryTimelineAction(
                              summary.next_upcoming_item!,
                              formatDateTime,
                            );
                            return nextAction ? ` · ${nextAction.label} ${nextAction.value}` : "";
                          })()}
                        </strong>
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}

              <section className="surface-card timeline-toolbar">
                <div className="timeline-toolbar-top">
                  <Field label="Search items">
                    <SearchInput
                      placeholder="Flight number, hotel, station, notes..."
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                  </Field>
                  <button
                    className={`button ${filtersOpen || activeFilterCount ? "button-primary" : "button-secondary"}`}
                    onClick={() => setFiltersOpen((current) => !current)}
                    type="button"
                  >
                    <Funnel size={16} />
                    Filters{activeFilterCount ? ` (${activeFilterCount})` : ""}
                  </button>
                </div>
                {filtersOpen ? (
                  <div className="timeline-toolbar-grid">
                    <Field label="Type">
                      <SelectInput
                        ariaLabel="Type"
                        options={[
                          { value: "all", label: "All types" },
                          ...orderedTimelineTypes.map((type) => {
                            const Icon = timelineTypeIcons[type];
                            return {
                              value: type,
                              label: timelineTypeLabels[type],
                              icon: <Icon size={16} strokeWidth={1.85} />,
                            };
                          }),
                        ]}
                        value={typeFilter}
                        onValueChange={setTypeFilter}
                      />
                    </Field>
                    <Field label="Status">
                      <SelectInput
                        ariaLabel="Status"
                        options={[
                          { value: "all", label: "All statuses" },
                          ...(
                            ["planned", "booked", "completed", "cancelled"] as const
                          ).map((status) => {
                            const Icon = timelineStatusIcons[status];
                            return {
                              value: status,
                              label: timelineStatusLabels[status],
                              icon: <Icon size={16} strokeWidth={1.85} />,
                            };
                          }),
                        ]}
                        value={statusFilter}
                        onValueChange={setStatusFilter}
                      />
                    </Field>
                    <div className="timeline-view-switch">
                      <span>View</span>
                      <div className="button-group compact-actions">
                        <button
                          className={`button ${viewMode === "chronological" ? "button-primary" : "button-secondary"}`}
                          onClick={() => setViewMode("chronological")}
                          type="button"
                        >
                          Chronological
                        </button>
                        <button
                          className={`button ${viewMode === "manual" ? "button-primary" : "button-secondary"}`}
                          onClick={() => setViewMode("manual")}
                          type="button"
                        >
                          Manual order
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}
                {viewMode === "manual" ? (
                  <p className="timeline-toolbar-note">
                    {canEdit
                      ? "Drag cards to set a custom reading order. Chronological view stays available anytime."
                      : "This view follows the trip&apos;s custom reading order set by the owner or editors."}
                  </p>
                ) : null}
              </section>
            </section>

            <KnownPlacesStrip items={timeline} onSelectItem={openTimelineItemDetail} />

            {summary?.missing_information.length ? (
              <div className="surface-card trip-inline-note">
                <strong>Missing details</strong>
                <p>
                  {summary.missing_information.slice(0, 2).join(" ")}
                  {summary.missing_information.length > 2 ? " More details can be filled in later from Trip details." : ""}
                </p>
              </div>
            ) : null}

            {timelineLoading ? <LoadingCard message="Refreshing timeline..." /> : null}
            {timelineError ? <FormMessage>{timelineError}</FormMessage> : null}
            {!timelineLoading ? (
              <TimelineList
                canCreate={canEdit}
                draggable={viewMode === "manual" && canEdit}
                emptyStateDescription={
                  hasActiveFilters
                    ? "Nothing matches this search yet. Try widening the filters or switch back to the full trip."
                    : "Start by adding your first flight, train, hotel, or event."
                }
                items={timeline}
                highlightedItemId={highlightedItemId}
                enableTravelPairs={viewMode === "chronological"}
                onReorder={handleReorder}
                reorderSaving={reorderSaving}
                onItemPatched={handleTimelineItemPatched}
                tripId={params.tripId}
              />
            ) : null}
          </>
        ) : null}

        {!tripLoading && !metaError && !trip ? (
          <EmptyState
            title="Trip not found"
            description="This trip may have been removed or is not available to your account."
            actionLabel="Back to trips"
            actionHref="/trips"
          />
        ) : null}
      </AppShell>
    </AuthGuard>
  );
}
