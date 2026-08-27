"use client";

import { useParams } from "next/navigation";

import { TimelineNew } from "../../../../../components/trippy/timeline-new";

export default function NewTimelineItemPage() {
  const { tripId } = useParams<{ tripId: string }>();
  return <TimelineNew tripId={tripId} />;
}
