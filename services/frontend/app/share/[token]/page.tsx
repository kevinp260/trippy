"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useAuth } from "../../../components/layout/auth-provider";
import { FormMessage } from "../../../components/ui/form-message";
import { LoadingCard } from "../../../components/ui/loading-card";
import type { Trip, TripMembership } from "../../../types";

type JoinResponse = {
  detail: string;
  trip: Trip;
  membership: TripMembership | null;
};

export default function ShareJoinPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const { ready, isAuthenticated, authorizedRequest } = useAuth();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready || !isAuthenticated) {
      return;
    }

    let cancelled = false;

    async function joinTrip() {
      try {
        const response = await authorizedRequest<JoinResponse>(`/share/${params.token}/join/`, {
          method: "POST",
        });
        if (!cancelled) {
          router.replace(`/trips/${response.trip.id}`);
        }
      } catch (joinError) {
        if (!cancelled) {
          setError(joinError instanceof Error ? joinError.message : "Unable to join this trip.");
        }
      }
    }

    void joinTrip();
    return () => {
      cancelled = true;
    };
  }, [authorizedRequest, isAuthenticated, params.token, ready, router]);

  if (!ready) {
    return (
      <main className="page-shell auth-page">
        <LoadingCard message="Preparing your invite..." />
      </main>
    );
  }

  if (!isAuthenticated) {
    const nextPath = `/share/${params.token}`;

    return (
      <main className="page-shell auth-page">
        <section className="auth-card surface-card">
          <span className="eyebrow">Tripline</span>
          <h1>Sign in to join this trip</h1>
          <p className="muted-copy">
            Trip invites attach to your account, so sign in first and we&apos;ll finish the join step right after.
          </p>
          <div className="hero-actions">
            <Link className="button button-primary" href={`/login?next=${encodeURIComponent(nextPath)}`}>
              Log in
            </Link>
            <Link className="button button-secondary" href="/register">
              Create account
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="page-shell auth-page">
      <section className="auth-card surface-card">
        <span className="eyebrow">Tripline</span>
        <h1>Joining trip</h1>
        <p className="muted-copy">Bringing this shared trip into your workspace now.</p>
        {error ? <FormMessage>{error}</FormMessage> : <LoadingCard message="Applying your invite..." />}
      </section>
    </main>
  );
}
