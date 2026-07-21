"use client";

import { useParams } from "next/navigation";

import { TrippyTimelineEdit } from "../../../../../components/trippy/trippy-timeline-edit";

export default function TimelineItemPage() {
  const { itemId, tripId } = useParams<{ itemId: string; tripId: string }>();
  return <TrippyTimelineEdit itemId={itemId} tripId={tripId} />;
}
