"use client";

import { useParams } from "next/navigation";

import { Memories } from "../../../../components/trippy/memories";

export default function TripMemoriesPage() {
  const { tripId } = useParams<{ tripId: string }>();
  return <Memories tripId={tripId} />;
}
