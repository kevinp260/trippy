"use client";

import { useEffect } from "react";

import {
  ACCOUNT_CACHE,
  OFFLINE_MAX_AGE_MS,
  OFFLINE_PREFIX,
  SYNCED_HEADER,
  clearOfflineData,
  dropExpiredOfflineData,
  readOfflineMeta,
  stampedCopy,
  tripCacheName,
  writeOfflineMeta,
} from "../../lib/offline";
import type { GlobeResponse, GlobeTrip, TimelineAttachment, TimelineResponse } from "../../types";
import { useAuth } from "../layout/auth-provider";
import { offlineTrips, todayDashboardPath } from "../trippy/data";

/**
 * Copies the trip in progress and the next one onto this device, so their
 * timeline, items, Today and tickets open without a connection
 * (docs/decisions/0024-offline-current-and-next-trip.md).
 *
 * Runs a few seconds after the app opens, when the connection comes back and
 * when the app comes to the front, at most once every half hour. Pages the
 * reader actually opens are kept fresh in between by the service worker.
 */

const SYNC_INTERVAL_MS = 30 * 60 * 1000;
/** The worker's cache of pages and static files (`public/sw.js`). */
const SHELL_PREFIX = "trippy-shell-";
const START_DELAY_MS = 4000;
// Two at a time, behind whatever the page itself is asking for: a trip is
// about a hundred requests, and nobody is waiting for them.
const CONCURRENCY = 2;
// Attachment types that count as "the ticket". Passport copies, maps and other
// files stay online only.
const TICKET_TYPES = new Set<TimelineAttachment["attachment_type"]>(["ticket", "booking"]);

/** The session ended: stop, and take everything with it. */
class SignedOut extends Error {}
/** The network went away mid-sync: stop, keep what is already there. */
class Unreachable extends Error {}

const ACCOUNT_PAGES = ["/today", "/trips", "/find"];

const absolute = (path: string) => new URL(path, window.location.origin).href;
const api = (path: string) => `/api/proxy${path}`;

async function fetchForDevice(path: string, accept = "application/json") {
  let response: Response;
  try {
    response = await fetch(path, { headers: { Accept: accept }, credentials: "same-origin", priority: "low" });
  } catch {
    throw new Unreachable();
  }
  // The worker answered from the device because the network failed. Storing
  // that again would re-stamp an old copy as new.
  if (response.headers.has(SYNCED_HEADER)) throw new Unreachable();
  if (response.status === 401) throw new SignedOut();
  return response;
}

/** Fetches and stores one URL. Returns the response when it was stored. */
async function keep(cache: Cache, kept: Set<string>, path: string, accept?: string) {
  const response = await fetchForDevice(path, accept);
  if (!response.ok) return null;
  await cache.put(path, await stampedCopy(response.clone()));
  kept.add(absolute(path));
  return response;
}

async function inPool(tasks: Array<() => Promise<unknown>>) {
  let next = 0;
  async function worker() {
    while (next < tasks.length) {
      const task = tasks[next];
      next += 1;
      await task();
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, tasks.length) }, worker));
}

/** The JavaScript and CSS a page needs, so it can start without a connection. */
function staticAssets(html: string) {
  const found = new Set<string>();
  for (const match of html.matchAll(/(?:\/_next\/)?static\/(?:chunks|css|media)\/[^"'\\\s)<>]+/g)) {
    const path = match[0].startsWith("/_next/") ? match[0] : `/_next/${match[0]}`;
    found.add(path);
  }
  return found;
}

function ticketFiles(items: TimelineResponse["items"]) {
  const files = new Map<string, TimelineAttachment>();
  for (const item of items) {
    const candidates = [item.primary_ticket_attachment, ...item.attachments, ...item.plan_attachments];
    for (const attachment of candidates) {
      if (!attachment) continue;
      if (attachment === item.primary_ticket_attachment || TICKET_TYPES.has(attachment.attachment_type)) {
        files.set(attachment.id, attachment);
      }
    }
  }
  return [...files.values()];
}

async function syncTrip(trip: GlobeTrip, pages: Set<string>) {
  const cache = await caches.open(tripCacheName(trip.id));
  const kept = new Set<string>();

  const overview = await keep(cache, kept, api(`/trips/${trip.id}/overview/`));
  if (!overview) {
    // Gone or no longer shared: nothing of it stays on the device.
    await caches.delete(tripCacheName(trip.id));
    return;
  }

  const timelineResponse = await keep(cache, kept, api(`/trips/${trip.id}/timeline/`));
  await inPool([
    `/trips/${trip.id}/map-data/`,
    `/trips/${trip.id}/destination-candidates/`,
    `/trips/${trip.id}/places/`,
    `/trips/${trip.id}/weather/`,
    todayDashboardPath(trip),
  ].map((path) => () => keep(cache, kept, api(path))));
  await keep(cache, kept, `/trips/${trip.id}`, "text/html");
  pages.add(`/trips/${trip.id}`);

  // Without the timeline the item list is unknown, so nothing is pruned.
  if (!timelineResponse) return;
  const { items } = (await timelineResponse.json()) as TimelineResponse;

  const planIds = new Set(items.map((item) => item.plan).filter((plan): plan is string => Boolean(plan)));
  const tasks: Array<() => Promise<unknown>> = [];
  for (const item of items) {
    tasks.push(() => keep(cache, kept, api(`/timeline-items/${item.id}/`)));
    tasks.push(() => keep(cache, kept, api(`/timeline-items/${item.id}/reminder/`)));
  }
  for (const planId of planIds) {
    tasks.push(() => keep(cache, kept, api(`/timeline-plans/${planId}/`)));
  }
  for (const attachment of ticketFiles(items)) {
    const path = api(`/attachments/${attachment.id}/download/?inline=true`);
    tasks.push(async () => {
      // A file never changes under the same id, so one copy is enough.
      if (await cache.match(path)) {
        kept.add(absolute(path));
        return;
      }
      await keep(cache, kept, path, "*/*");
    });
  }
  await inPool(tasks);

  // Items deleted since the last sync go too.
  for (const request of await cache.keys()) {
    if (!kept.has(request.url)) await cache.delete(request);
  }
}

async function warmStaticAssets(pages: Set<string>) {
  const assets = new Set<string>();
  for (const page of pages) {
    const stored = await caches.match(page, { ignoreVary: true });
    if (!stored) continue;
    staticAssets(await stored.text()).forEach((asset) => assets.add(asset));
  }
  // Fetched rather than stored here: the worker caches /_next/static/ files
  // itself as they pass through, in the shell cache where they belong.
  await inPool([...assets].map((asset) => () => fetch(asset, { priority: "low" }).catch(() => undefined)));
  await dropOldAssets(assets);
}

/**
 * Old builds' JavaScript, which nothing asks for any more. The worker keeps
 * every file it passes on, so each deploy left the last one's behind.
 */
async function dropOldAssets(inUse: Set<string>) {
  const wanted = new Set([...inUse].map(absolute));
  for (const key of (await caches.keys()).filter((name) => name.startsWith(SHELL_PREFIX))) {
    const cache = await caches.open(key);
    for (const request of await cache.keys()) {
      if (!new URL(request.url).pathname.startsWith("/_next/static/") || wanted.has(request.url)) continue;
      const saved = Date.parse((await cache.match(request))?.headers.get("date") ?? "");
      if (Date.now() - saved > OFFLINE_MAX_AGE_MS) await cache.delete(request);
    }
  }
}

let running: Promise<void> | null = null;

async function runSync(userId: number) {
  if (!("caches" in window) || !navigator.onLine) return;
  // Without a worker in control the copies could never be served.
  if (!navigator.serviceWorker?.controller) return;

  const meta = await readOfflineMeta();
  if (meta && meta.userId !== userId) {
    await clearOfflineData();
  } else if (meta && Date.now() - Date.parse(meta.syncedAt) < SYNC_INTERVAL_MS) {
    return;
  }

  try {
    const account = await caches.open(ACCOUNT_CACHE);
    const accountKept = new Set<string>();
    const globeResponse = await keep(account, accountKept, api("/trips/globe/"));
    if (!globeResponse) return;
    const { trips } = (await globeResponse.json()) as GlobeResponse;
    await keep(account, accountKept, api("/notifications/settings/"));
    // The installed app opens on /today, which is what you want at the
    // airport. Their own data is in the trip caches below.
    for (const page of ACCOUNT_PAGES) {
      await keep(account, accountKept, page, "text/html");
    }

    const chosen = offlineTrips(trips);
    const pages = new Set<string>(ACCOUNT_PAGES);
    for (const trip of chosen) {
      await syncTrip(trip, pages);
    }

    // Trips that are no longer the current or next one leave the device.
    const wanted = new Set(chosen.map((trip) => tripCacheName(trip.id)));
    for (const key of await caches.keys()) {
      if (key.startsWith(`${OFFLINE_PREFIX}trip-`) && !wanted.has(key)) await caches.delete(key);
    }

    await writeOfflineMeta({ userId, syncedAt: new Date().toISOString(), tripIds: chosen.map((trip) => trip.id) });
    await warmStaticAssets(pages);
  } catch (error) {
    if (error instanceof SignedOut) {
      await clearOfflineData();
      return;
    }
    if (error instanceof Unreachable) return;
    throw error;
  }
}

export function syncOfflineTrips(userId: number) {
  running ??= runSync(userId).finally(() => {
    running = null;
  });
  return running;
}

export function OfflineSync() {
  const { ready, user } = useAuth();
  const userId = user?.id ?? null;
  const locked = Boolean(user?.deletion_scheduled_for || user?.legal?.blocking);
  const deletionScheduled = Boolean(user?.deletion_scheduled_for);

  // Past the age limit, whoever is or is not signed in.
  useEffect(() => {
    void dropExpiredOfflineData();
  }, []);

  // An account scheduled for deletion keeps nothing on the device.
  useEffect(() => {
    if (deletionScheduled) void clearOfflineData();
  }, [deletionScheduled]);

  useEffect(() => {
    if (!ready || userId === null || locked) return undefined;
    const run = () => {
      void syncOfflineTrips(userId).catch(() => undefined);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") run();
    };
    // After the page has had its own requests.
    const timer = window.setTimeout(run, START_DELAY_MS);
    window.addEventListener("online", run);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", run);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [locked, ready, userId]);

  return null;
}
