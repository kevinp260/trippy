"use client";

import { useParams } from "next/navigation";

import { TripPage } from "../../../../components/trippy/trip";

export default function TripDetailPage() {
  const { tripId } = useParams<{ tripId: string }>();
  return <TripPage tripId={tripId} />;
}
