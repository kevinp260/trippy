"use client";

import { useParams } from "next/navigation";

import { TripFormPage } from "../../../../components/trippy/trip-form-page";

export default function TripEditPage() {
  const { tripId } = useParams<{ tripId: string }>();
  return <TripFormPage tripId={tripId} />;
}
