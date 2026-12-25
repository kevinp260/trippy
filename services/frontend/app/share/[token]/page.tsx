"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useAuth } from "../../../components/layout/auth-provider";
import { FormMessage } from "../../../components/ui/form-message";
import { PublicFooter, PublicHeader } from "../../../components/public/public-chrome";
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

  const nextQuery = `?next=${encodeURIComponent(`/share/${params.token}`)}`;
  const signedOut = ready && !isAuthenticated;

  return (
    <main className="auth-screen">
      <PublicHeader />
      <div className="auth-screen-body">
        <section className="auth-screen-card">
          {signedOut ? (
            <>
              <h1>You are invited to a trip</h1>
              <p>Log in or create an account and the trip opens straight away. The invite works for 24 hours.</p>
              {/* Both carry the way back here. An invited person is often new,
                  and without it a new account landed on an empty globe. */}
              <div className="auth-screen-actions">
                <Link className="auth-screen-button" href={`/register${nextQuery}`}>Create account</Link>
                <Link className="auth-screen-button is-quiet" href={`/login${nextQuery}`}>Log in</Link>
              </div>
            </>
          ) : error ? (
            <>
              <h1>This invite did not work</h1>
              <FormMessage>{error}</FormMessage>
              <p>Ask the person who sent it for a new link.</p>
              <div className="auth-screen-actions">
                <Link className="auth-screen-button is-quiet" href="/trips">Go to your trips</Link>
              </div>
            </>
          ) : (
            <>
              <h1>Opening your trip</h1>
              <p role="status">One moment.</p>
            </>
          )}
        </section>
      </div>
      <PublicFooter />
    </main>
  );
}
