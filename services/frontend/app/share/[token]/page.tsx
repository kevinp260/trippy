"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useAuth } from "../../../components/layout/auth-provider";
import { EntryScreen } from "../../../components/public/entry-screen";
import type { Trip, TripMembership } from "../../../types";
import { FormMessage, LinkButton } from "../../../components/kit";
import { formatRequestError } from "../../../lib/request-error";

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
          setError(formatRequestError(joinError, "Unable to join this trip."));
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

  // Both ways in carry the way back here. An invited person is often new, and
  // without it a new account landed on an empty globe.
  if (signedOut) {
    return (
      <EntryScreen
        intro="Log in or create an account and the trip opens straight away. The invite works for 24 hours."
        title="You are invited to a trip"
      >
        <LinkButton href={`/register${nextQuery}`} wide>Create account</LinkButton>
        <LinkButton href={`/login${nextQuery}`} variant="secondary" wide>Log in</LinkButton>
      </EntryScreen>
    );
  }

  if (error) {
    return (
      <EntryScreen intro="Ask the person who sent it for a new link." title="This invite did not work">
        <FormMessage>{error}</FormMessage>
        <LinkButton href="/trips" variant="secondary" wide>Go to your trips</LinkButton>
      </EntryScreen>
    );
  }

  return <EntryScreen intro="One moment." status title="Opening your trip" />;
}
