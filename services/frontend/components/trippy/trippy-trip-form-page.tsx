"use client";

import { ArrowLeft, CalendarDays, Clock3, MapPin, WalletCards } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { TripForm } from "../forms/trip-form";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import type { Trip } from "../../types";
import { TrippyDetailSection, TrippyResourceList, TrippyResourceRow } from "./trippy-detail-components";
import styles from "./trippy-prototypes.module.css";
import { formatRequestError, TrippyPageHeading, TrippyRequestSurface } from "./trippy-integrated-common";
import { TrippyLinkButton, TrippyShell } from "./trippy-ui";

export function TrippyTripFormPage({ tripId }: { tripId?: string }) {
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

  const backHref = tripId ? `/trips/${tripId}` : "/globe";
  return (
    <AuthGuard>
      <TrippyShell currentTrip={trip}>
        <TrippyPageHeading
          actions={<TrippyLinkButton href={backHref} icon={ArrowLeft} variant="secondary">Back</TrippyLinkButton>}
          copy="Keep dates, location, timezone, and trip defaults aligned with the timeline."
          eyebrow={tripId ? "Trip settings" : "New trip"}
          title={tripId ? trip?.title ?? "Edit trip" : "Create a trip"}
        />
        {loading ? <TrippyRequestSurface noun="trip" state="loading" /> : null}
        {!loading && error ? <TrippyRequestSurface error={error} noun="trip" state="error" /> : null}
        {!loading && !error && (!tripId || trip) ? (
          trip?.access_role === "reader" ? <TrippyRequestSurface noun="editable trip" state="empty" /> : (
            <div className={styles.editorWorkspace}>
              {saved ? <p className={styles.editorSaved}>Changes saved.</p> : null}
              <main>
                <TrippyDetailSection eyebrow={tripId ? "Trip settings" : "New journey"} title="Core details">
                  <div className={styles.trippyFormBridge}>
                    <TripForm embedded onSubmit={saveTrip} submitLabel={tripId ? "Save changes" : "Create trip"} trip={trip} />
                  </div>
                </TrippyDetailSection>
              </main>
              <aside>
                <TrippyDetailSection eyebrow="Defaults" title="Timeline context">
                  <TrippyResourceList>
                    <TrippyResourceRow icon={MapPin} meta={trip?.main_location || "Flexible"} title="Main location" />
                    <TrippyResourceRow icon={CalendarDays} meta={trip?.start_date && trip?.end_date ? `${trip.start_date} to ${trip.end_date}` : "Dates open"} title="Trip dates" />
                    <TrippyResourceRow icon={Clock3} meta={trip?.timezone || "Europe/Tirane"} title="Default timezone" />
                    <TrippyResourceRow icon={WalletCards} meta={trip?.currency || "EUR"} title="Default currency" />
                  </TrippyResourceList>
                </TrippyDetailSection>
              </aside>
            </div>
          )
        ) : null}
      </TrippyShell>
    </AuthGuard>
  );
}
