"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { AuthGuard } from "../../components/layout/auth-guard";
import { AppShell } from "../../components/layout/app-shell";
import { useAuth } from "../../components/layout/auth-provider";
import { EmptyState } from "../../components/ui/empty-state";
import { FormMessage } from "../../components/ui/form-message";
import { LoadingCard } from "../../components/ui/loading-card";
import { StatusBadge } from "../../components/ui/status-badge";
import { formatDate } from "../../lib/formatters";
import type { PaginatedResponse, Trip } from "../../types";

export default function TripsPage() {
  const router = useRouter();
  const { authorizedRequest } = useAuth();
  const [status, setStatus] = useState<"upcoming" | "past" | "draft">("upcoming");
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadTrips() {
      setLoading(true);
      setError(null);
      try {
        const response = await authorizedRequest<PaginatedResponse<Trip>>(`/trips/?status=${status}`);
        if (!cancelled) {
          setTrips(response.results);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "Unable to load trips.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadTrips();
    return () => {
      cancelled = true;
    };
  }, [authorizedRequest, status]);

  useEffect(() => {
    router.prefetch("/trips/new");
    trips.forEach((trip) => {
      router.prefetch(`/trips/${trip.id}`);
    });
  }, [router, trips]);

  return (
    <AuthGuard>
      <AppShell
        title="Your trips"
        subtitle="Build around what is next, then fill in the rest as booking details land."
        action={
          <Link className="button button-primary" href="/trips/new">
            New trip
          </Link>
        }
      >
        <section className="trips-status-bar">
          <div className="trip-status-switch">
            {[
              ["upcoming", "Upcoming"],
              ["draft", "Draft"],
              ["past", "Past"],
            ].map(([value, label]) => (
              <button
                key={value}
                aria-pressed={status === value}
                className={`trip-status-option ${status === value ? "is-active" : ""}`}
                onClick={() => setStatus(value as typeof status)}
                type="button"
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        {loading ? <LoadingCard message="Loading your trips..." /> : null}
        {error ? <FormMessage>{error}</FormMessage> : null}
        {!loading && !error && !trips.length ? (
          <EmptyState
            title="No trips in this view"
            description="Create one real itinerary and start with just the items you already know."
            actionLabel="Create trip"
            actionHref="/trips/new"
          />
        ) : null}

        {!loading && !error && trips.length ? (
          <section className="card-grid">
            {trips.map((trip) => (
              <Link className="surface-card trip-card" href={`/trips/${trip.id}`} key={trip.id}>
                <div className="trip-card-top trip-card-top-compact">
                  <div className="trip-card-copy">
                    <h2>{trip.title}</h2>
                    <p className="trip-card-subtitle">
                      {trip.main_location || "Location still open"}
                      {trip.is_owner ? "" : ` · shared by ${trip.owner_username}`}
                    </p>
                  </div>
                  <StatusBadge tone={trip.access_role === "reader" ? "neutral" : trip.is_owner ? "accent" : "warning"}>
                    {trip.access_role}
                  </StatusBadge>
                </div>
                <div className="meta-grid">
                  <div>
                    <span>Dates</span>
                    <strong>
                      {trip.start_date ? formatDate(trip.start_date) : "Open plan"}
                      {trip.end_date ? ` to ${formatDate(trip.end_date)}` : ""}
                    </strong>
                  </div>
                  <div>
                    <span>Timeline items</span>
                    <strong>{trip.items_count ?? 0}</strong>
                  </div>
                </div>
              </Link>
            ))}
          </section>
        ) : null}
      </AppShell>
    </AuthGuard>
  );
}
