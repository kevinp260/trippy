"use client";

import { Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import type { GlobeResponse } from "../../types";
import { openSheet } from "../../lib/sheet-url";
import { Button } from "../kit";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { Shell } from "../layout/shell";
import { formatRequestError, RequestSurface } from "./common";
import { chooseCurrentTrip } from "./data";
import { TripPage } from "./trip";

/**
 * The trip that matters now: the one under way, or the next to start. It is
 * the trip's own page, which opens on today, so there is one plan to know.
 */
export function Today() {
  const { authorizedRequest, isAuthenticated, ready } = useAuth();
  // Undefined until the trips are known, null when there are none.
  const [tripId, setTripId] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const globe = await authorizedRequest<GlobeResponse>("/trips/globe/");
      setTripId(chooseCurrentTrip(globe.trips)?.id ?? null);
    } catch (loadError) {
      setError(formatRequestError(loadError, "Unable to load your trips."));
    }
  }, [authorizedRequest]);

  useEffect(() => {
    if (!ready || !isAuthenticated) return;
    void load();
  }, [isAuthenticated, load, ready]);

  if (tripId) return <TripPage tripId={tripId} />;

  return (
    <AuthGuard>
      <Shell busy={tripId === undefined && !error}>
        {error ? <RequestSurface error={error} noun="trips" onRetry={() => void load()} state="error" /> : null}
        {!error && tripId === null ? (
          <RequestSurface
            action={<Button icon={Plus} onClick={() => openSheet({ open: "add", kind: "trip" })}>Create a trip</Button>}
            copy="Add where you are going and when. During the trip, this shows what is next."
            noun="trips"
            state="empty"
          />
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
