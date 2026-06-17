"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { TripForm } from "../../../components/forms/trip-form";
import { AuthGuard } from "../../../components/layout/auth-guard";
import { AppShell } from "../../../components/layout/app-shell";
import { useAuth } from "../../../components/layout/auth-provider";
import type { Trip } from "../../../types";

export default function NewTripPage() {
  const router = useRouter();
  const { authorizedRequest } = useAuth();

  useEffect(() => {
    router.prefetch("/trips");
  }, [router]);

  async function handleCreate(payload: Record<string, unknown>) {
    const trip = await authorizedRequest<Trip>("/trips/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    router.push(`/trips/${trip.id}`);
  }

  return (
    <AuthGuard>
      <AppShell
        title="Create a trip"
        subtitle="Set the trip frame first. The timeline can stay light until the details land."
        action={
          <Link className="button button-secondary" href="/trips">
            Trips
          </Link>
        }
      >
        <TripForm submitLabel="Create trip" onSubmit={handleCreate} />
      </AppShell>
    </AuthGuard>
  );
}
