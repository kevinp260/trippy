"use client";

import { ArrowLeft, CalendarClock, MapPin, PlaneTakeoff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { TimelinePlanForm } from "../forms/timeline-plan-form";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { buildQuickAddPreset, QUICK_ADD_TEMPLATES, type QuickAddTemplate } from "../../lib/quick-add-templates";
import { buildCanonicalKnownPlaces } from "../../lib/known-places";
import type { TimelinePlan, TripOverviewResponse, TripPlace } from "../../types";
import {
  DetailSection,
  ResourceList,
  ResourceRow,
} from "./detail-components";
import styles from "./styles.module.css";
import { formatRequestError, PageHeading, RequestSurface } from "./common";
import { Badge, LinkButton, Shell } from "./ui";

export function TimelineNew({ tripId }: { tripId: string }) {
  const router = useRouter();
  const { authorizedRequest } = useAuth();
  const [overview, setOverview] = useState<TripOverviewResponse | null>(null);
  const [tripPlaces, setTripPlaces] = useState<TripPlace[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState<QuickAddTemplate>("scratch");
  const [resetKey, setResetKey] = useState(0);

  useEffect(() => {
    const requestedTemplate = new URLSearchParams(window.location.search).get("template") as QuickAddTemplate | null;
    if (!QUICK_ADD_TEMPLATES.some((template) => template.value === requestedTemplate)) return;
    setSelectedTemplate(requestedTemplate as QuickAddTemplate);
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

  const preset = useMemo(() => buildQuickAddPreset(selectedTemplate, overview), [overview, selectedTemplate]);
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
      <Shell currentTrip={overview?.trip}>
        <PageHeading
          actions={<LinkButton href={`/trips/${tripId}`} icon={ArrowLeft} variant="secondary">Timeline</LinkButton>}
          copy="Add the next stop, ride, booking, stay, or reminder. Unconfirmed details can remain flexible."
          eyebrow="Timeline"
          title="Add an item"
        />
        {loading ? <RequestSurface noun="trip defaults" state="loading" /> : null}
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
                  <p className={styles.mutedCopy}>The incoming quick-add preset has preselected the item type and any nearby placement hints.</p>
                </DetailSection>
              ) : null}
            </aside>
          </div>
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
