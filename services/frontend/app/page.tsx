import { redirect } from "next/navigation";

import { AuthLanding } from "../components/auth/auth-landing";
import { getSingleParam } from "../lib/auth-notices";

// This route used to load three faces of its own — Archivo, Instrument Sans and
// Martian Mono — which nothing else in the product used. It is the first page
// anybody sees and the last one that should introduce a typeface: it now uses
// the Inter and Fraunces already loaded in the root layout, like every other
// page, and downloads three fewer families before painting.

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;

  // The forms used to live on this page, reached as /?mode=login. That URL has
  // been in circulation — in emails, and in anything anyone bookmarked — so it
  // keeps working and carries its notices to the page that now owns them.
  const mode = getSingleParam(params.mode);
  if (mode === "login" || mode === "register") {
    const forwarded = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (key === "mode" || typeof value === "undefined") continue;
      if (Array.isArray(value)) value.forEach((entry) => forwarded.append(key, entry));
      else forwarded.set(key, value);
    }
    const query = forwarded.toString();
    redirect(query ? `/${mode}?${query}` : `/${mode}`);
  }

  return <AuthLanding />;
}
