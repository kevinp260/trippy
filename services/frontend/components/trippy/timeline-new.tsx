"use client";

import { ArrowLeft, CalendarClock, MapPin, PlaneTakeoff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { attachTicket } from "../forms/attach-ticket";
import { TimelinePlanForm, type TicketDraft } from "../forms/timeline-plan-form";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { buildQuickAddPreset, QUICK_ADD_TEMPLATES, type QuickAddGap, type QuickAddTemplate } from "../../lib/quick-add-templates";
import { buildCanonicalKnownPlaces } from "../../lib/known-places";
import type { TimelineItemType, TimelinePlan, TripOverviewResponse, TripPlace } from "../../types";
import addStyles from "./add-item.module.css";
import { formatDayHeading, localDateKey, timelineAnchor, tripStatus } from "./data";
import { TravelIcon } from "./travel-components";
import {
  DetailSection,
  ResourceList,
  ResourceRow,
} from "./detail-components";
import styles from "./styles.module.css";
import { formatRequestError, PageHeading, RequestSurface } from "./common";
import { Button, Shell } from "./ui";

/** What each kind of item asks for, so the tile says what comes next. */
const TILE_HINTS: Record<QuickAddTemplate, string> = {
  flight: "Departure, arrival, reference",
  train: "Stations, times, seat or reference",
  bus: "Stops, times, reference",
  hotel: "Place, check-in, check-out",
  transport: "From, to, pickup time",
  activity: "Place and time",
  restaurant: "Place and table time",
  event: "Name, venue, time",
  reminder: "What and when",
  scratch: "Anything else",
};

function templateType(template: QuickAddTemplate): TimelineItemType {
  return template === "scratch" ? "custom" : template;
}

/** A `YYYY-MM-DD` key from the address bar, or null if it is not one. */
function dateParam(value: string | null) {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

export function TimelineNew({ tripId }: { tripId: string }) {
  const router = useRouter();
  const { authorizedRequest } = useAuth();
  const [overview, setOverview] = useState<TripOverviewResponse | null>(null);
  const [tripPlaces, setTripPlaces] = useState<TripPlace[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Null until a type is chosen: a new item starts on the type tiles unless
  // the link that opened it already named one (a gap, a quick-add preset).
  const [selectedTemplate, setSelectedTemplate] = useState<QuickAddTemplate | null>(null);
  const [gap, setGap] = useState<QuickAddGap | null>(null);
  const [dayFromLink, setDayFromLink] = useState<string | null>(null);
  const [paramsRead, setParamsRead] = useState(false);
  const [resetKey, setResetKey] = useState(0);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // Set by a day heading on the trip page.
    setDayFromLink(dateParam(params.get("date")));
    // Set by a gap row on the trip page: the items either side of the gap.
    const after = params.get("after");
    if (after) setGap({ afterId: after, beforeId: params.get("before") });
    const requestedTemplate = params.get("template") as QuickAddTemplate | null;
    if (QUICK_ADD_TEMPLATES.some((template) => template.value === requestedTemplate)) {
      setSelectedTemplate(requestedTemplate as QuickAddTemplate);
      setResetKey((value) => value + 1);
    }
    setParamsRead(true);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      authorizedRequest<TripOverviewResponse>(`/trips/${tripId}/overview/`),
      authorizedRequest<TripPlace[]>(`/trips/${tripId}/places/`),
    ])
      .then(([response, places]) => {
        if (!cancelled) {
          setOverview(response);
          setTripPlaces(places);
        }
      })
      .catch((loadError) => {
        if (!cancelled) setError(formatRequestError(loadError, "Unable to load this trip."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [authorizedRequest, tripId]);

  const preset = useMemo(
    () => buildQuickAddPreset(selectedTemplate ?? "scratch", overview, gap),
    [gap, overview, selectedTemplate],
  );

  // The day the new item most likely falls on: the day or gap it was started
  // from, else today during the trip, else the trip's first day.
  const defaultDate = useMemo(() => {
    if (dayFromLink) return dayFromLink;
    if (gap && overview) {
      const after = overview.items.find((item) => item.id === gap.afterId);
      const anchor = after ? after.end_at || timelineAnchor(after) : null;
      if (anchor) return localDateKey(new Date(anchor));
    }
    const trip = overview?.trip;
    if (!trip) return null;
    if (tripStatus(trip) === "Current") return localDateKey();
    return trip.start_date ?? null;
  }, [dayFromLink, gap, overview]);
  const gapCopy = useMemo(() => {
    if (!gap || !overview) return null;
    const title = (id: string | null) => {
      const item = id ? overview.items.find((entry) => entry.id === id) : undefined;
      return item ? item.display_title || item.title : null;
    };
    const after = title(gap.afterId);
    const before = title(gap.beforeId);
    if (!after) return null;
    return before
      ? `Fills the gap after ${after}, before ${before}. Change anything that doesn't fit.`
      : `Fills the time after ${after}. Change anything that doesn't fit.`;
  }, [gap, overview]);
  const knownPlaces = useMemo(() => buildCanonicalKnownPlaces(overview?.items ?? []), [overview?.items]);

  async function createPlan(payload: Record<string, unknown>, extras: { ticket: TicketDraft }) {
    const plan = await authorizedRequest<TimelinePlan>(`/trips/${tripId}/plans/`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    // The plan exists from here on; a ticket that fails to attach is reported
    // on the item page, never by keeping this form up to be saved twice.
    const ticketOk = await attachTicket(authorizedRequest, plan.id, extras.ticket);
    const itemId = plan.timeline_items[0]?.id;
    const notice = ticketOk ? "" : "?notice=ticket-failed";
    router.push(itemId ? `/trips/${tripId}/timeline/${itemId}${notice}` : `/trips/${tripId}`);
  }

  function chooseTemplate(template: QuickAddTemplate) {
    setSelectedTemplate(template);
    setResetKey((value) => value + 1);
  }

  return (
    <AuthGuard>
      <Shell busy={loading} currentTrip={overview?.trip}>
        <PageHeading
          copy="Add the next stop, ride, booking, stay, or reminder. Unconfirmed details can remain flexible."
          eyebrow="Timeline"
          title="Add an item"
        />
        {!loading && error ? <RequestSurface error={error} noun="trip defaults" state="error" /> : null}
        {!loading && !error && overview && paramsRead && selectedTemplate === null ? (
          <section aria-labelledby="type-heading" className={addStyles.typeStep}>
            <div className={addStyles.typeStepHeading}>
              <h2 id="type-heading">What are you adding?</h2>
              {defaultDate ? <span>For {formatDayHeading(defaultDate)}</span> : null}
            </div>
            <div className={addStyles.typeTiles}>
              {QUICK_ADD_TEMPLATES.map((template) => (
                <button
                  className={addStyles.typeTile}
                  key={template.value}
                  onClick={() => chooseTemplate(template.value)}
                  type="button"
                >
                  <TravelIcon type={templateType(template.value)} />
                  <strong>{template.label}</strong>
                  <span>{TILE_HINTS[template.value]}</span>
                </button>
              ))}
            </div>
          </section>
        ) : null}
        {!loading && !error && overview && selectedTemplate !== null ? (
          <div className={styles.editorWorkspace}>
            <main>
              <DetailSection
                actions={gap ? null : (
                  <Button icon={ArrowLeft} onClick={() => setSelectedTemplate(null)} variant="tertiary">All types</Button>
                )}
                eyebrow="Timeline editor"
                title="New booking plan"
              >
                <div className={`${styles.trippyFormBridge} ${styles.createFormBridge}`}>
                  <TimelinePlanForm
                    embedded
                    contextHints={preset.contextHints}
                    defaultCurrency={overview.trip.currency}
                    defaultDate={defaultDate}
                    initialPlacements={preset.initialPlacements}
                    initialPlaces={preset.initialPlaces}
                    initialValues={preset.initialValues}
                    knownPlaces={knownPlaces}
                    onSubmit={createPlan}
                    resetKey={resetKey}
                    submitLabel="Create item"
                    tripId={tripId}
                    tripPlaces={tripPlaces}
                    tripTimezone={overview.trip.timezone}
                  />
                </div>
              </DetailSection>
            </main>
            <aside>
              <DetailSection eyebrow="Trip context" title="Planning defaults">
                <ResourceList>
                  <ResourceRow icon={PlaneTakeoff} meta={`${overview.items.length} timeline item${overview.items.length === 1 ? "" : "s"}`} title={overview.trip.title} />
                  <ResourceRow icon={MapPin} meta={`${tripPlaces.length} saved place${tripPlaces.length === 1 ? "" : "s"}`} title="Place library" />
                  <ResourceRow icon={CalendarClock} meta={overview.trip.timezone} title="Default timezone" />
                </ResourceList>
              </DetailSection>
              {gapCopy || defaultDate ? (
                <DetailSection eyebrow="Starting from" title={gap ? "A gap" : "A day"}>
                  <p className={styles.mutedCopy}>
                    {gapCopy ?? `Dates start on ${formatDayHeading(defaultDate as string)}. Type the times; change the day if it is wrong.`}
                  </p>
                </DetailSection>
              ) : null}
            </aside>
          </div>
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
