"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";

import { TimelinePlanForm } from "../../../../../components/forms/timeline-plan-form";
import { AuthGuard } from "../../../../../components/layout/auth-guard";
import { AppShell } from "../../../../../components/layout/app-shell";
import { useAuth } from "../../../../../components/layout/auth-provider";
import { FormMessage } from "../../../../../components/ui/form-message";
import { LoadingCard } from "../../../../../components/ui/loading-card";
import {
  buildQuickAddPreset,
  buildQuickAddSummary,
  QUICK_ADD_TEMPLATES,
  type QuickAddTemplate,
} from "../../../../../lib/quick-add-templates";
import type { TimelineItem, TimelinePlan, TripOverviewResponse } from "../../../../../types";


function buildKnownPlaceOptions(items: TimelineItem[]) {
  return items
    .filter((item) => item.location_name)
    .map((item) => ({
      id: item.id,
      label: `${item.location_name} (${item.display_title || item.title})`,
      type: item.type,
      locationName: item.location_name ?? "",
      mapsUrl: item.maps_url,
    }));
}

export default function NewTimelineItemPage() {
  const params = useParams<{ tripId: string }>();
  const router = useRouter();
  const { authorizedRequest } = useAuth();
  const [overview, setOverview] = useState<TripOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState<QuickAddTemplate>("scratch");
  const [templateResetKey, setTemplateResetKey] = useState(0);
  const [formDirty, setFormDirty] = useState(false);
  const [pendingTemplate, setPendingTemplate] = useState<QuickAddTemplate | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadTripOverview() {
      setLoading(true);
      setError(null);
      try {
        const tripData = await authorizedRequest<TripOverviewResponse>(`/trips/${params.tripId}/overview/`);
        if (!cancelled) {
          setOverview(tripData);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "Unable to load this trip.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadTripOverview();
    return () => {
      cancelled = true;
    };
  }, [authorizedRequest, params.tripId]);

  useEffect(() => {
    router.prefetch(`/trips/${params.tripId}`);
  }, [params.tripId, router]);

  async function handleCreate(payload: Record<string, unknown>) {
    const plan = await authorizedRequest<TimelinePlan>(`/trips/${params.tripId}/plans/`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const firstItemId = plan.timeline_items[0]?.id;
    router.push(firstItemId ? `/trips/${params.tripId}/timeline/${firstItemId}` : `/trips/${params.tripId}`);
  }

  const quickAddPreset = useMemo(
    () => buildQuickAddPreset(selectedTemplate, overview),
    [overview, selectedTemplate],
  );
  const quickAddSummary = useMemo(() => buildQuickAddSummary(overview), [overview]);
  const knownPlaces = useMemo(() => buildKnownPlaceOptions(overview?.items ?? []), [overview?.items]);

  function applyTemplate(template: QuickAddTemplate) {
    setSelectedTemplate(template);
    setTemplateResetKey((current) => current + 1);
    setPendingTemplate(null);
  }

  function handleTemplateSelect(template: QuickAddTemplate) {
    if (template === selectedTemplate) {
      return;
    }

    if (formDirty) {
      setPendingTemplate(template);
      return;
    }

    applyTemplate(template);
  }

  return (
    <AuthGuard>
      <AppShell
        title={overview?.trip.title ?? "Add timeline item"}
        subtitle="Add the next stop, ride, booking, or reminder. Exact times can stay flexible while plans are still moving."
        action={
          <Link className="button button-secondary" href={`/trips/${params.tripId}`}>
            Timeline
          </Link>
        }
      >
        {loading ? <LoadingCard message="Loading trip defaults..." /> : null}
        {error ? <FormMessage>{error}</FormMessage> : null}
        {!loading && !error ? (
          <>
            <section className="surface-card quick-add-panel">
              <div className="section-heading compact">
                <div>
                  <h2>Quick add</h2>
                  <p className="muted-copy">
                    Start from the shape that matches the booking, then adjust only the details that matter.
                  </p>
                </div>
                {quickAddSummary ? (
                  <p className="quick-add-summary">
                    <strong>Next in trip</strong>
                    <span>{quickAddSummary.label}</span>
                    <span>{quickAddSummary.detail}</span>
                  </p>
                ) : null}
              </div>
              <div className="quick-add-template-row">
                {QUICK_ADD_TEMPLATES.map((template) => (
                  <button
                    key={template.value}
                    className={`quick-add-template-button ${selectedTemplate === template.value ? "is-active" : ""}`}
                    onClick={() => handleTemplateSelect(template.value)}
                    type="button"
                  >
                    {template.label}
                  </button>
                ))}
              </div>
            </section>

            <TimelinePlanForm
              contextHints={quickAddPreset.contextHints}
              initialPlacements={quickAddPreset.initialPlacements}
              initialValues={quickAddPreset.initialValues}
              onDirtyChange={setFormDirty}
              onSubmit={handleCreate}
              resetKey={templateResetKey}
              tripId={params.tripId}
              knownPlaces={knownPlaces}
              submitLabel="Create plan"
              tripTimezone={overview?.trip.timezone}
            />
          </>
        ) : null}
        {pendingTemplate ? (
          <div
            aria-label="Replace current draft"
            aria-modal="true"
            className="confirm-modal-overlay"
            role="dialog"
          >
            <div className="confirm-modal-card surface-card">
              <h3>Replace the current draft?</h3>
              <p>
                Switching templates will reset the fields you have already entered for this new plan.
              </p>
              <div className="confirm-modal-actions">
                <button
                  className="button button-secondary"
                  onClick={() => setPendingTemplate(null)}
                  type="button"
                >
                  Keep editing
                </button>
                <button
                  className="button button-primary"
                  onClick={() => applyTemplate(pendingTemplate)}
                  type="button"
                >
                  Switch template
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </AppShell>
    </AuthGuard>
  );
}
