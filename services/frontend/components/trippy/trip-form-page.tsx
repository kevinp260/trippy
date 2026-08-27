"use client";

import { ArrowLeft, CalendarDays, Clock3, MapPin, WalletCards } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { TripForm } from "../forms/trip-form";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import type { Trip } from "../../types";
import { DetailSection, ResourceList, ResourceRow } from "./detail-components";
import styles from "./styles.module.css";
import { formatRequestError, PageHeading, RequestSurface } from "./common";
import { LinkButton, Shell } from "./ui";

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

  const backHref = tripId ? `/trips/${tripId}` : "/globe";
  return (
    <AuthGuard>
      <Shell currentTrip={trip}>
        <PageHeading
          actions={<LinkButton href={backHref} icon={ArrowLeft} variant="secondary">Back</LinkButton>}
          copy="Keep dates, location, timezone, and trip defaults aligned with the timeline."
          eyebrow={tripId ? "Trip settings" : "New trip"}
          title={tripId ? trip?.title ?? "Edit trip" : "Create a trip"}
        />
        {loading ? <RequestSurface noun="trip" state="loading" /> : null}
        {!loading && error ? <RequestSurface error={error} noun="trip" state="error" /> : null}
        {!loading && !error && (!tripId || trip) ? (
          trip?.access_role === "reader" ? <RequestSurface noun="editable trip" state="empty" /> : (
            <div className={styles.editorWorkspace}>
              {saved ? <p className={styles.editorSaved}>Changes saved.</p> : null}
              <main>
                <DetailSection eyebrow={tripId ? "Trip settings" : "New journey"} title="Core details">
                  <div className={styles.trippyFormBridge}>
                    <TripForm embedded onSubmit={saveTrip} submitLabel={tripId ? "Save changes" : "Create trip"} trip={trip} />
                  </div>
                </DetailSection>
              </main>
              <aside>
                <DetailSection eyebrow="Defaults" title="Timeline context">
                  <ResourceList>
                    <ResourceRow icon={MapPin} meta={trip?.main_location || "Flexible"} title="Main location" />
                    <ResourceRow icon={CalendarDays} meta={trip?.start_date && trip?.end_date ? `${trip.start_date} to ${trip.end_date}` : "Dates open"} title="Trip dates" />
                    <ResourceRow icon={Clock3} meta={trip?.timezone || "Europe/Tirane"} title="Default timezone" />
                    <ResourceRow icon={WalletCards} meta={trip?.currency || "EUR"} title="Default currency" />
                  </ResourceList>
                </DetailSection>
              </aside>
            </div>
          )
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
