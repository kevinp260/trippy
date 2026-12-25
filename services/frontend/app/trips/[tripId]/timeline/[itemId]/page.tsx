import { redirect } from "next/navigation";

import { sheetHref } from "../../../../../lib/sheet-url";

/** Where reminders and older links point: the item, open over its trip. */
export default async function TimelineItemPage({ params, searchParams }: {
  params: Promise<{ itemId: string; tripId: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { itemId, tripId } = await params;
  const { notice } = await searchParams;
  redirect(sheetHref(`/trips/${tripId}`, { item: itemId, notice }));
}
