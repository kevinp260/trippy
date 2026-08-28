"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import type { GlobeResponse } from "../../types";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import styles from "./styles.module.css";
import { chooseCurrentTrip } from "./data";
import { formatRequestError, PageHeading, RequestSurface } from "./common";
import { LinkButton, Shell } from "./ui";

/**
 * Memories is a trip-scoped route, but it is offered as a global nav item.
 * This resolves the trip so the nav entry always leads somewhere, for the pages
 * that do not already know one. Pages that do pass `navTripId` to the Shell and
 * link straight to the trip, skipping this hop; both sides pick the trip with
 * `chooseCurrentTrip`, so they always agree on which one Memories opens.
 */
export function MemoriesEntry() {
  const router = useRouter();
  const { authorizedRequest } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasTrips, setHasTrips] = useState(true);

  const resolveTrip = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await authorizedRequest<GlobeResponse>("/trips/globe/");
      const trip = chooseCurrentTrip(response.trips);
      if (!trip) {
        setHasTrips(false);
        setLoading(false);
        return;
      }
      router.replace(`/trips/${trip.id}/memories`);
    } catch (requestError) {
      setError(formatRequestError(requestError, "your trips"));
      setLoading(false);
    }
  }, [authorizedRequest, router]);

  useEffect(() => {
    void resolveTrip();
  }, [resolveTrip]);

  return (
    <AuthGuard>
      <Shell>
        {loading ? <RequestSurface noun="memories" state="loading" /> : null}
        {!loading && error ? (
          <RequestSurface error={error} noun="memories" onRetry={() => void resolveTrip()} state="error" />
        ) : null}
        {!loading && !error && !hasTrips ? (
          <>
            <PageHeading
              copy="Memories are saved against a trip, so there is nowhere to put them yet."
              eyebrow="Memories"
              title="No trips yet"
            />
            <div className={styles.fallbackPanel}>
              <div>
                <span className={styles.eyebrow}>Start here</span>
                <h3>Add a trip first</h3>
              </div>
              <LinkButton href="/trips/new">New trip</LinkButton>
            </div>
          </>
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
