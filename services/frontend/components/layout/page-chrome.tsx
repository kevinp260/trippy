"use client";

import type { LucideIcon } from "lucide-react";
import { createContext, useContext } from "react";

/** What a page offers to do: buttons beside its title, the rest behind the dots. */
export type PageAction = {
  id: string;
  label: string;
  icon: LucideIcon;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  /** `primary` is the filled button; `shown` stays in sight; the rest go behind the dots. */
  weight?: "primary" | "shown";
};

/** Where back goes from the current route. */
export const BackContext = createContext<{ href: string; label: string } | null>(null);

export function useBackTarget() {
  return useContext(BackContext);
}

const ROOT_PATHS = new Set(["/trips", "/today", "/memories", "/find", "/design-system"]);

/**
 * Where back goes from here, and what to call it.
 *
 * Derived from the path rather than written per page, so every page under a
 * trip returns to the trip and everything under the account to the account.
 */
export function backTarget(pathname: string, currentTrip?: { id: string; title: string } | null) {
  if (ROOT_PATHS.has(pathname)) return null;
  if (pathname === "/profile") return { href: "/today", label: "Now" };
  if (pathname.startsWith("/profile/")) return { href: "/profile", label: "Account" };

  const trip = /^\/trips\/([^/]+)(\/.+)?$/.exec(pathname);
  if (!trip) return null;
  // `/trips/new` arrives here too, and returns to the library like a trip does.
  if (!trip[2]) return { href: "/trips", label: "Trips" };
  // Memories is a tab, not somewhere you went from the trip, so it has no
  // parent to go back to.
  if (trip[2] === "/memories") return null;
  // The trip may not have loaded yet, hence the fallback.
  return { href: `/trips/${trip[1]}`, label: currentTrip?.title || "Trip" };
}
