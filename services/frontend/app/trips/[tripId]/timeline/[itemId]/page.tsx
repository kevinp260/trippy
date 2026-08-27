"use client";

import { useParams } from "next/navigation";

import { TimelineEdit } from "../../../../../components/trippy/timeline-edit";

export default function TimelineItemPage() {
  const { itemId, tripId } = useParams<{ itemId: string; tripId: string }>();
  return <TimelineEdit itemId={itemId} tripId={tripId} />;
}
