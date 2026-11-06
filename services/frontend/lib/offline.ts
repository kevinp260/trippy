/**
 * Trips kept on this device for offline use: names, clearing, and whether what
 * the page is showing came from the network or from the device.
 *
 * The copying is done by `components/pwa/offline-sync.tsx`; the service worker
 * (`public/sw.js`) serves the copies when the network fails. The constants
 * here must match the worker's. Why the scope is what it is:
 * docs/decisions/0024-offline-current-and-next-trip.md.
 */

export const OFFLINE_PREFIX = "trippy-offline-";
/** The trip list, notification settings and the /today and /trips pages. */
export const ACCOUNT_CACHE = `${OFFLINE_PREFIX}account`;
export const tripCacheName = (tripId: string) => `${OFFLINE_PREFIX}trip-${tripId}`;
/** Set on every stored copy. A response that carries it came from the device. */
export const SYNCED_HEADER = "X-Trippy-Synced-At";
/** Nothing older is served or kept: the sign-in behind it has expired by then. */
export const OFFLINE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

const META_URL = "/__trippy-offline/meta";

export type OfflineMeta = {
  /** Whose trips these are. A different account clears them first. */
  userId: number;
  /** When the last complete sync finished. */
  syncedAt: string;
  tripIds: string[];
};

function cachesAvailable() {
  return typeof window !== "undefined" && "caches" in window;
}

/** Removes every trip copy on this device. Safe to call at any time. */
export async function clearOfflineData() {
  if (!cachesAvailable()) return;
  try {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(OFFLINE_PREFIX)).map((key) => caches.delete(key)));
  } catch {
    // Storage can be unavailable (private mode, quota errors); nothing to clear.
  }
  setFromDevice(null);
}

export async function readOfflineMeta(): Promise<OfflineMeta | null> {
  if (!cachesAvailable()) return null;
  try {
    const cache = await caches.open(ACCOUNT_CACHE);
    const response = await cache.match(META_URL);
    return response ? ((await response.json()) as OfflineMeta) : null;
  } catch {
    return null;
  }
}

export async function writeOfflineMeta(meta: OfflineMeta) {
  const cache = await caches.open(ACCOUNT_CACHE);
  await cache.put(META_URL, new Response(JSON.stringify(meta), { headers: { "Content-Type": "application/json" } }));
}

/** Clears copies whose last sync is past the age limit. Runs on every app start. */
export async function dropExpiredOfflineData() {
  const meta = await readOfflineMeta();
  if (meta && Date.now() - Date.parse(meta.syncedAt) >= OFFLINE_MAX_AGE_MS) {
    await clearOfflineData();
  }
}

/** A copy of `response` stamped with now, ready to store. */
export async function stampedCopy(response: Response) {
  const headers = new Headers(response.headers);
  // Pages vary on Next.js router headers; a stored copy must match a plain
  // navigation to the same URL.
  headers.delete("Vary");
  headers.set(SYNCED_HEADER, new Date().toISOString());
  return new Response(await response.blob(), { status: response.status, statusText: response.statusText, headers });
}

// --- Shown from the device --------------------------------------------------
// The API client reports each proxied response here. When the service worker
// answered from the device, the stamp says when that copy was synced, and the
// offline notice in the shell says so.

let fromDevice: string | null = null;
const listeners = new Set<() => void>();

function setFromDevice(value: string | null) {
  if (value === fromDevice) return;
  fromDevice = value;
  listeners.forEach((listener) => listener());
}

export function noteResponseSource(response: Response) {
  const stamp = response.headers.get(SYNCED_HEADER);
  if (!stamp) {
    setFromDevice(null);
    return;
  }
  // A page built from several copies is as old as its oldest one.
  setFromDevice(fromDevice && fromDevice < stamp ? fromDevice : stamp);
}

/** A new page starts with no answer yet; the shell calls this on route change. */
export function resetFromDevice() {
  setFromDevice(null);
}

export function subscribeFromDevice(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getFromDevice() {
  return fromDevice;
}
