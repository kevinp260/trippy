"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { TripForm } from "../../../../components/forms/trip-form";
import { AuthGuard } from "../../../../components/layout/auth-guard";
import { AppShell } from "../../../../components/layout/app-shell";
import { useAuth } from "../../../../components/layout/auth-provider";
import { EmptyState } from "../../../../components/ui/empty-state";
import { FormMessage } from "../../../../components/ui/form-message";
import { InfoRow } from "../../../../components/ui/info-row";
import { LoadingCard } from "../../../../components/ui/loading-card";
import { StatusBadge } from "../../../../components/ui/status-badge";
import { formatDate } from "../../../../lib/formatters";
import type { Trip } from "../../../../types";

export default function TripEditPage() {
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

  async function handleTripUpdate(payload: Record<string, unknown>) {
    const updated = await authorizedRequest<Trip>(`/trips/${params.tripId}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    setTrip(updated);
  }

  const canEdit = trip ? trip.access_role !== "reader" : false;

  return (
    <AuthGuard>
      <AppShell
        title={trip?.title ?? "Trip details"}
        subtitle="Keep the trip frame tidy here: dates, location, timezone, and the details that support the timeline."
        action={
          <Link className="button button-secondary" href={`/trips/${params.tripId}`}>
            Timeline
          </Link>
        }
      >
        {loading ? <LoadingCard message="Loading trip details..." /> : null}
        {error ? <FormMessage>{error}</FormMessage> : null}

        {!loading && !error && trip ? (
          canEdit ? (
            <TripForm trip={trip} submitLabel="Update trip" onSubmit={handleTripUpdate} />
          ) : (
            <div className="surface-card detail-panel stack-list">
              <div className="section-heading compact">
                <div>
                  <h2>Trip details</h2>
                  <p>This trip was shared with you as read-only.</p>
                </div>
                <StatusBadge tone="neutral">{trip.access_role}</StatusBadge>
              </div>
              <InfoRow label="Owner" value={trip.owner_username} />
              <InfoRow
                label="Dates"
                value={`${trip.start_date ? formatDate(trip.start_date) : "Open"}${trip.end_date ? ` to ${formatDate(trip.end_date)}` : ""}`}
              />
              <InfoRow label="Location" value={trip.main_location || "Flexible"} />
              <InfoRow label="Timezone" value={trip.timezone} />
              <InfoRow label="Currency" value={trip.currency} />
              {trip.description ? (
                <div className="stack-list">
                  <strong>Description</strong>
                  <p className="muted-copy">{trip.description}</p>
                </div>
              ) : null}
            </div>
          )
        ) : null}

        {!loading && !error && !trip ? (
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
