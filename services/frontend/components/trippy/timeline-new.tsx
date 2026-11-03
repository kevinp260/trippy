"use client";

import { CalendarClock, MapPin, PlaneTakeoff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { TimelinePlanForm } from "../forms/timeline-plan-form";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { buildQuickAddPreset, QUICK_ADD_TEMPLATES, type QuickAddGap, type QuickAddTemplate } from "../../lib/quick-add-templates";
import { buildCanonicalKnownPlaces } from "../../lib/known-places";
import type { TimelinePlan, TripOverviewResponse, TripPlace } from "../../types";
import {
  DetailSection,
  ResourceList,
  ResourceRow,
} from "./detail-components";
import styles from "./styles.module.css";
import { formatRequestError, PageHeading, RequestSurface } from "./common";
import { Badge, Shell } from "./ui";

export function TimelineNew({ tripId }: { tripId: string }) {
  const router = useRouter();
  const { authorizedRequest } = useAuth();
  const [overview, setOverview] = useState<TripOverviewResponse | null>(null);
  const [tripPlaces, setTripPlaces] = useState<TripPlace[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState<QuickAddTemplate>("scratch");
  const [gap, setGap] = useState<QuickAddGap | null>(null);
  const [resetKey, setResetKey] = useState(0);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedTemplate = params.get("template") as QuickAddTemplate | null;
    if (!QUICK_ADD_TEMPLATES.some((template) => template.value === requestedTemplate)) return;
    setSelectedTemplate(requestedTemplate as QuickAddTemplate);
    // Set by a gap row on the trip page: the items either side of the gap.
    const after = params.get("after");
    if (after) setGap({ afterId: after, beforeId: params.get("before") });
    setResetKey((value) => value + 1);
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

  const preset = useMemo(() => buildQuickAddPreset(selectedTemplate, overview, gap), [gap, overview, selectedTemplate]);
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

  async function createPlan(payload: Record<string, unknown>) {
    const plan = await authorizedRequest<TimelinePlan>(`/trips/${tripId}/plans/`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const itemId = plan.timeline_items[0]?.id;
    router.push(itemId ? `/trips/${tripId}/timeline/${itemId}` : `/trips/${tripId}`);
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
        {!loading && !error && overview ? (
          <div className={styles.editorWorkspace}>
            <main>
              <DetailSection eyebrow="Timeline editor" title="New booking plan">
                <div className={`${styles.trippyFormBridge} ${styles.createFormBridge}`}>
                  <TimelinePlanForm
                    embedded
                    contextHints={preset.contextHints}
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
              {selectedTemplate !== "scratch" ? (
                <DetailSection actions={<Badge>{selectedTemplate}</Badge>} eyebrow="Preset" title="Quick add">
                  <p className={styles.mutedCopy}>{gapCopy ?? "The incoming quick-add preset has preselected the item type and any nearby placement hints."}</p>
                </DetailSection>
              ) : null}
            </aside>
          </div>
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
