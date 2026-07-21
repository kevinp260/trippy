"use client";

import { useParams } from "next/navigation";

import { TrippyTrip } from "../../../components/trippy/trippy-trip";

export default function TripDetailPage() {
  const { tripId } = useParams<{ tripId: string }>();
  return <TrippyTrip tripId={tripId} />;
}
