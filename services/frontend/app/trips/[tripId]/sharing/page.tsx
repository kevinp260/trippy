"use client";

import { useParams } from "next/navigation";

import { Sharing } from "../../../../components/trippy/sharing";

export default function TripSharingPage() {
  const { tripId } = useParams<{ tripId: string }>();
  return <Sharing tripId={tripId} />;
}
