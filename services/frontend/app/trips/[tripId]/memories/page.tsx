"use client";

import { useParams } from "next/navigation";

import { TrippyMemories } from "../../../../components/trippy/trippy-memories";

export default function TripMemoriesPage() {
  const { tripId } = useParams<{ tripId: string }>();
  return <TrippyMemories tripId={tripId} />;
}
