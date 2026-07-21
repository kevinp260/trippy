"use client";

import { useParams } from "next/navigation";

import { TrippyTripFormPage } from "../../../../components/trippy/trippy-trip-form-page";

export default function TripEditPage() {
  const { tripId } = useParams<{ tripId: string }>();
  return <TrippyTripFormPage tripId={tripId} />;
}
