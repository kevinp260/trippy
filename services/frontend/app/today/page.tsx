"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { AuthGuard } from "../../components/layout/auth-guard";
import { AppShell } from "../../components/layout/app-shell";
import { useAuth } from "../../components/layout/auth-provider";
import { TimelineList } from "../../components/timeline/timeline-list";
import { EmptyState } from "../../components/ui/empty-state";
import { FormMessage } from "../../components/ui/form-message";
import { LoadingCard } from "../../components/ui/loading-card";
import { formatDate } from "../../lib/formatters";
import type { TimelineItem, TodayTimelineResponse } from "../../types";

function getLocalDateStamp() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function TodayPage() {
  const { authorizedRequest } = useAuth();
  const [response, setResponse] = useState<TodayTimelineResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadToday() {
      setLoading(true);
      setError(null);
      try {
        const localDate = getLocalDateStamp();
        const browserTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        const data = await authorizedRequest<TodayTimelineResponse>(
          `/timeline-items/today/?date=${localDate}&timezone=${encodeURIComponent(browserTimezone)}`,
        );
        if (!cancelled) {
          setResponse(data);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "Unable to load today view.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadToday();
    return () => {
      cancelled = true;
    };
  }, [authorizedRequest]);

  function handleTimelineItemPatched(updatedItem: TimelineItem) {
    setResponse((current) =>
      current
        ? {
            ...current,
            items: current.items.map((entry) => (entry.id === updatedItem.id ? updatedItem : entry)),
          }
        : current,
    );
  }

  return (
    <AuthGuard>
      <AppShell
        title="Today"
        subtitle={
          response
            ? `What matters on ${formatDate(response.date)} across your trips.`
            : "A quick sweep of what lands today."
        }
        action={
          <Link className="button button-secondary" href="/trips">
            All trips
          </Link>
        }
      >
        {loading ? <LoadingCard message="Loading today view..." /> : null}
        {error ? <FormMessage>{error}</FormMessage> : null}

        {!loading && !error && response && !response.items.length ? (
          <EmptyState
            title="Nothing scheduled for today"
            description="Enjoy the breathing room, or open a trip and add the next move when you are ready."
            actionLabel="Browse trips"
            actionHref="/trips"
          />
        ) : null}

        {!loading && !error && response?.items.length ? (
          <TimelineList
            canCreate={false}
            emptyStateDescription="Nothing is landing today."
            items={response.items}
            onItemPatched={handleTimelineItemPatched}
            showTripTitle
          />
        ) : null}
      </AppShell>
    </AuthGuard>
  );
}
