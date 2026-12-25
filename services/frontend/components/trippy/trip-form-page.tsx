"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { TripForm } from "../forms/trip-form";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import type { Trip } from "../../types";
import { DetailSection } from "./detail-components";
import styles from "./styles.module.css";
import { formatRequestError, PageHeading, RequestSurface } from "./common";
import { Shell } from "./ui";

export function TripFormPage({ tripId }: { tripId?: string }) {
  const router = useRouter();
  const { authorizedRequest } = useAuth();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [loading, setLoading] = useState(Boolean(tripId));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!tripId) return;
    let cancelled = false;
    setLoading(true);
    authorizedRequest<Trip>(`/trips/${tripId}/`)
      .then((response) => {
        if (!cancelled) setTrip(response);
      })
      .catch((loadError) => {
        if (!cancelled) setError(formatRequestError(loadError, "Unable to load this trip."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [authorizedRequest, tripId]);

  async function saveTrip(payload: Record<string, unknown>) {
    const updated = await authorizedRequest<Trip>(tripId ? `/trips/${tripId}/` : "/trips/", {
      method: tripId ? "PATCH" : "POST",
      body: JSON.stringify(payload),
    });
    if (!tripId) {
      router.replace(`/trips/${updated.id}`);
      return;
    }
    setTrip(updated);
    setSaved(true);
  }

  return (
    <AuthGuard>
      <Shell busy={loading} currentTrip={trip}>
        <PageHeading
          copy={tripId ? undefined : "Only the title is needed. Everything can be changed later."}
          eyebrow={tripId ? "Trip settings" : undefined}
          title={tripId ? trip?.title ?? "Edit trip" : "Create a trip"}
        />
        {!loading && error ? <RequestSurface error={error} noun="trip" state="error" /> : null}
        {!loading && !error && (!tripId || trip) ? (
          trip?.access_role === "reader" ? <RequestSurface noun="editable trip" state="empty" /> : (
            <div className={`${styles.editorWorkspace} ${styles.editorWorkspaceNarrow}`}>
              {saved ? <p className={styles.editorSaved}>Changes saved.</p> : null}
              <main>
                <DetailSection>
                  <div className={styles.trippyFormBridge}>
                    <TripForm embedded onSubmit={saveTrip} submitLabel={tripId ? "Save changes" : "Create trip"} trip={trip} />
                  </div>
                </DetailSection>
              </main>
            </div>
          )
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
