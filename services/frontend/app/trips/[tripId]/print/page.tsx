"use client";

import { useParams } from "next/navigation";

import { TrippyPrint } from "../../../../components/trippy/trippy-print";

export default function TripPrintPage() {
  const { tripId } = useParams<{ tripId: string }>();
  return <TrippyPrint tripId={tripId} />;
}
