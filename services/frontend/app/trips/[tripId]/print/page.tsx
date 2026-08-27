"use client";

import { useParams } from "next/navigation";

import { Print } from "../../../../components/trippy/print";

export default function TripPrintPage() {
  const { tripId } = useParams<{ tripId: string }>();
  return <Print tripId={tripId} />;
}
