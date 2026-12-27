import { redirect } from "next/navigation";

import { sheetHref } from "../../../lib/sheet-url";

/** A trip is created in Add, over the list of trips. */
export default function NewTripPage() {
  redirect(sheetHref("/trips", { open: "add", kind: "trip" }));
}
