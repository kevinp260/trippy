"use client";

import { ImageIcon, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import type { GlobeResponse } from "../../types";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { PageHeading } from "../layout/page-heading";
import { chooseCurrentTrip } from "./data";
import { formatRequestError, RequestSurface } from "./common";
import { MemoriesLoading } from "./loading";
import { openSheet } from "../../lib/sheet-url";
import { Button, StatePanel } from "../kit";
import { Shell } from "../layout/shell";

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
      setError(formatRequestError(requestError, "Unable to load your trips."));
      setLoading(false);
    }
  }, [authorizedRequest, router]);

  useEffect(() => {
    void resolveTrip();
  }, [resolveTrip]);

  if (loading) return <AuthGuard waiting={<MemoriesLoading />}><MemoriesLoading /></AuthGuard>;

  return (
    <AuthGuard waiting={<MemoriesLoading />}>
      <Shell>
        <PageHeading title="Memories" />
        {!loading && error ? (
          <RequestSurface error={error} noun="memories" onRetry={() => void resolveTrip()} state="error" />
        ) : null}
        {!loading && !error && !hasTrips ? (
          <StatePanel
            action={<Button icon={Plus} onClick={() => openSheet({ open: "add", kind: "trip" })}>New trip</Button>}
            icon={ImageIcon}
            title="No memories yet"
          >
            Photos and videos live with a trip, so start with one.
          </StatePanel>
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
