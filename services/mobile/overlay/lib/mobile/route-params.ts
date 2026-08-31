"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * Reads route params from the address bar rather than from the router.
 *
 * A static export prerenders one file per dynamic route, using whatever
 * placeholder `generateStaticParams` named. Those params are baked into the
 * prerendered payload, so `useParams()` inside the native build reports the
 * placeholder — `_id`, `_key` — no matter which URL was actually opened. That
 * is worse than a missing route: the app would confidently load the wrong
 * record. Verified against the running dev backend, which received
 * `/auth/verify-email/_key/` for a request to `/auth/verify-email/TESTKEY123/`.
 *
 * The URL itself is always right, so these hooks parse it directly.
 *
 * The value is read in an effect rather than during the first render because
 * the first client render has to reproduce the prerendered HTML exactly or
 * React reports a hydration mismatch. Every screen that uses this opens in a
 * loading state anyway, so the extra render costs nothing visible.
 */
function matchPattern(pattern: string, pathname: string): Record<string, string> {
  const expected = pattern.split("/").filter(Boolean);
  const actual = pathname.split("/").filter(Boolean);
  const params: Record<string, string> = {};

  expected.forEach((segment, index) => {
    if (!segment.startsWith(":")) return;
    const value = actual[index];
    if (value === undefined) return;
    try {
      params[segment.slice(1)] = decodeURIComponent(value);
    } catch {
      params[segment.slice(1)] = value;
    }
  });

  return params;
}

/**
 * @param pattern the route with its params named, e.g. `/trips/:tripId/edit`.
 */
export function useRouteParams<T extends Record<string, string>>(pattern: string): Partial<T> {
  // Not the source of the params, only a signal that the route changed: it is
  // subject to the same placeholder problem, but it still changes on every
  // navigation, which is all this needs it for.
  const routerPathname = usePathname();
  const [pathname, setPathname] = useState("");

  useEffect(() => {
    setPathname(window.location.pathname);
  }, [routerPathname]);

  return matchPattern(pattern, pathname) as Partial<T>;
}
