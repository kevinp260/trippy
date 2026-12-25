import { redirect } from "next/navigation";

import { sheetHref } from "../../../../../lib/sheet-url";

/** Where older links to the add form point: Add, open over its trip. */
export default async function TimelineNewPage({ params, searchParams }: {
  params: Promise<{ tripId: string }>;
  searchParams: Promise<{ template?: string; date?: string; after?: string; before?: string }>;
}) {
  const { tripId } = await params;
  const { template, date, after, before } = await searchParams;
  redirect(sheetHref(`/trips/${tripId}`, { open: "add", kind: template, date, after, before }));
}
