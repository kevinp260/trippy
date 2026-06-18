"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

import { TimelinePlanForm } from "../../../../../components/forms/timeline-plan-form";
import { AuthGuard } from "../../../../../components/layout/auth-guard";
import { AppShell } from "../../../../../components/layout/app-shell";
import { useAuth } from "../../../../../components/layout/auth-provider";
import { FormMessage } from "../../../../../components/ui/form-message";
import { LoadingCard } from "../../../../../components/ui/loading-card";
import type { TimelinePlan, Trip } from "../../../../../types";

export default function NewTimelineItemPage() {
  const params = useParams<{ tripId: string }>();
  const router = useRouter();
  const { authorizedRequest } = useAuth();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadTrip() {
      setLoading(true);
      setError(null);
      try {
        const tripData = await authorizedRequest<Trip>(`/trips/${params.tripId}/`);
        if (!cancelled) {
          setTrip(tripData);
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

    void loadTrip();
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

  return (
    <AuthGuard>
      <AppShell
        title={trip?.title ?? "Add timeline item"}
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
          <TimelinePlanForm
            tripId={params.tripId}
            submitLabel="Create plan"
            tripTimezone={trip?.timezone}
            onSubmit={handleCreate}
          />
        ) : null}
      </AppShell>
    </AuthGuard>
  );
}
