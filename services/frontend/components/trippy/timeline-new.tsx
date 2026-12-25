"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { attachTicket } from "../forms/attach-ticket";
import { TimelinePlanForm, type TicketDraft } from "../forms/timeline-plan-form";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { buildQuickAddPreset, QUICK_ADD_TEMPLATES, type QuickAddGap, type QuickAddTemplate } from "../../lib/quick-add-templates";
import { sheetHref } from "../../lib/sheet-url";
import { buildCanonicalKnownPlaces } from "../../lib/known-places";
import type { TimelineItemType, TimelinePlan, TripOverviewResponse, TripPlace } from "../../types";
import { formatDayHeading, localDateKey, timelineAnchor, tripStatus } from "./data";
import { formatRequestError, RequestSurface } from "./common";
import { Button, KindGrid, Narrow, Section, TypeTile } from "../kit";
import { Shell } from "../layout/shell";
import { PageHeading } from "../layout/page-heading";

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
    router.push(itemId ? sheetHref(`/trips/${tripId}`, { item: itemId, notice: ticketOk ? undefined : "ticket-failed" }) : `/trips/${tripId}`);
  }

  function chooseTemplate(template: QuickAddTemplate) {
    setSelectedTemplate(template);
    setResetKey((value) => value + 1);
  }

  return (
    <AuthGuard>
      <Shell busy={loading} currentTrip={overview?.trip}>
        <PageHeading
          copy={selectedTemplate === null ? "Fill in what you know now. The rest can wait." : gapCopy ?? (defaultDate ? `Starts on ${formatDayHeading(defaultDate)}. Change the day if it is wrong.` : undefined)}
          title="Add to the trip"
        />
        {!loading && error ? <RequestSurface error={error} noun="trip defaults" state="error" /> : null}
        {!loading && !error && overview && paramsRead && selectedTemplate === null ? (
          <Section note={defaultDate ? `For ${formatDayHeading(defaultDate)}` : undefined} title="What are you adding?">
            <KindGrid
              label="What are you adding?"
              onChoose={(value) => chooseTemplate(value as QuickAddTemplate)}
              options={QUICK_ADD_TEMPLATES.map((template) => ({
                value: template.value,
                label: template.label,
                note: TILE_HINTS[template.value],
                tile: <TypeTile type={templateType(template.value)} />,
              }))}
            />
          </Section>
        ) : null}
        {!loading && !error && overview && selectedTemplate !== null ? (
          <Narrow>
              <Section
                actions={gap ? null : (
                  <Button icon={ArrowLeft} onClick={() => setSelectedTemplate(null)} variant="quiet">All types</Button>
                )}
                title={QUICK_ADD_TEMPLATES.find((template) => template.value === selectedTemplate)?.label}
              >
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
                    submitLabel="Add to the trip"
                    tripId={tripId}
                    tripPlaces={tripPlaces}
                    tripTimezone={overview.trip.timezone}
                  />
              </Section>
          </Narrow>
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
