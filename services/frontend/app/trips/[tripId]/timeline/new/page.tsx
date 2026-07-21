"use client";

import { useParams } from "next/navigation";

import { TrippyTimelineNew } from "../../../../../components/trippy/trippy-timeline-new";

export default function NewTimelineItemPage() {
  const { tripId } = useParams<{ tripId: string }>();
  return <TrippyTimelineNew tripId={tripId} />;
}
