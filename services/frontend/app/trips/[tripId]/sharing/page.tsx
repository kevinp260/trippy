"use client";

import { useParams } from "next/navigation";

import { TrippySharing } from "../../../../components/trippy/trippy-sharing";

export default function TripSharingPage() {
  const { tripId } = useParams<{ tripId: string }>();
  return <TrippySharing tripId={tripId} />;
}
