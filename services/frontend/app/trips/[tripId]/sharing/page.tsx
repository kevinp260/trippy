import { redirect } from "next/navigation";

import { sheetHref } from "../../../../lib/sheet-url";

/** Where older links point. It is a sheet over the trip now. */
export default async function TripSharingPage({ params }: { params: Promise<{ tripId: string }> }) {
  const { tripId } = await params;
  redirect(sheetHref(`/trips/${tripId}`, { open: "people" }));
}
