"use client";

import type { LucideIcon } from "lucide-react";
import { createContext, useContext, useEffect, useRef } from "react";

/**
 * What a page offers to do.
 *
 * Declared as data because one action shows in two places that are not in the
 * same part of the document: beside the page's title on a wide screen, and in
 * the bar at the top of a phone. One declaration, two renderers.
 */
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

export type PageChromePayload = { title: string; subtitle: string; actions: PageAction[] };

export const NO_ACTIONS: PageAction[] = [];
export const NO_CHROME: PageChromePayload = { title: "", subtitle: "", actions: NO_ACTIONS };

export const PageChromeContext = createContext<{
  publish: (payload: PageChromePayload) => void;
  back: { href: string; label: string } | null;
} | null>(null);

/** Where back goes from the current route, for a heading that renders its own. */
export function useBackTarget() {
  return useContext(PageChromeContext)?.back ?? null;
}

/**
 * Tell the shell what this page is called and what it offers.
 *
 * Only works from inside `Shell`, which is where the provider lives: a page
 * component renders `Shell` and so sits above it. A page that keeps its own
 * heading renders `PageChrome` as a child instead.
 *
 * The heading the bar watches is found by its `data-page-heading` attribute
 * rather than passed as a ref, for the same reason.
 */
export function usePageChrome({ title, subtitle, actions }: {
  title?: string | null;
  subtitle?: string | null;
  actions?: PageAction[];
}) {
  const publish = useContext(PageChromeContext)?.publish;
  const resolvedTitle = title ?? "";
  const resolvedSubtitle = subtitle ?? "";
  const resolvedActions = actions ?? NO_ACTIONS;
  // Actions close over page state, so the array is rebuilt every render. The
  // effect keys on what the bar can actually see rather than on identity.
  const signature = resolvedActions
    .map((action) => `${action.id}:${action.label}:${action.href ?? ""}:${action.disabled ? "off" : "on"}`)
    .join("|");
  const latest = useRef(resolvedActions);
  latest.current = resolvedActions;

  useEffect(() => {
    if (!publish) return undefined;
    publish({ title: resolvedTitle, subtitle: resolvedSubtitle, actions: latest.current });
    // Cleared on the way out, so a title never survives into the next route.
    return () => publish(NO_CHROME);
  }, [publish, resolvedTitle, resolvedSubtitle, signature]);
}

/** `usePageChrome` as a child, for a page that keeps its own heading. */
export function PageChrome(chrome: { title?: string | null; subtitle?: string | null; actions?: PageAction[] }) {
  usePageChrome(chrome);
  return null;
}

const ROOT_PATHS = new Set(["/globe", "/dashboard", "/trips", "/today", "/memories", "/design-system"]);

/**
 * Where back goes from here, and what to call it.
 *
 * Derived from the path rather than written per page, so every page under a
 * trip returns to the trip and everything under the account to the account.
 */
export function backTarget(pathname: string, currentTrip?: { id: string; title: string } | null) {
  if (ROOT_PATHS.has(pathname)) return null;
  if (pathname === "/profile") return { href: "/globe", label: "Globe" };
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
