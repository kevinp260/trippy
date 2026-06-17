"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { AuthGuard } from "../../../../components/layout/auth-guard";
import { AppShell } from "../../../../components/layout/app-shell";
import { useAuth } from "../../../../components/layout/auth-provider";
import { SharingPanel } from "../../../../components/trips/sharing-panel";
import { EmptyState } from "../../../../components/ui/empty-state";
import { FormMessage } from "../../../../components/ui/form-message";
import { LoadingCard } from "../../../../components/ui/loading-card";
import type { Trip } from "../../../../types";

export default function TripSharingPage() {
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

  return (
    <AuthGuard>
      <AppShell
        title={trip?.title ?? "Sharing"}
        action={
          <Link className="button button-secondary" href={`/trips/${params.tripId}`}>
            Timeline
          </Link>
        }
      >
        {loading ? <LoadingCard message="Loading sharing settings..." /> : null}
        {error ? <FormMessage>{error}</FormMessage> : null}

        {!loading && !error && trip ? (
          trip.is_owner ? (
            <SharingPanel authorizedRequest={authorizedRequest} onTripChange={setTrip} trip={trip} />
          ) : (
            <EmptyState
              title="Sharing is owner-managed"
              description="Only the trip owner can create invite links or change collaborator roles."
              actionLabel="Back to timeline"
              actionHref={`/trips/${params.tripId}`}
            />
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
