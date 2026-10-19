/**
 * Getting this browser subscribed to reminders, and reporting honestly when it
 * cannot be.
 *
 * The browser work and the calls to the server are kvn-notify-web's
 * (https://www.npmjs.com/package/kvn-notify-web). Its endpoints are reached
 * through the proxy like every other API call (/api/proxy/notify/...), which
 * adds the login, so the client needs no token of its own.
 *
 * Five states matter and the UI has to say something different for each:
 * unsupported (no service worker or no Push API, or not a secure origin),
 * needs-install (iPhone and iPad allow push only once the site is on the Home
 * Screen), `default` (never asked), `granted`, and `denied`. `denied` is the
 * one that bites: the browser will not prompt again, so a button that asks
 * does nothing at all and the person is left tapping it.
 */

import {
  createClient,
  isSupported,
  KvnNotifyError,
  needsInstall,
  type KvnNotifyClient,
} from "kvn-notify-web";

export type PushPermission = "unsupported" | "needs-install" | "default" | "granted" | "denied";

// `navigator.serviceWorker.ready` never settles when no worker is coming. Five
// seconds turns "never" into "no", which callers can report.
const READY_TIMEOUT_MS = 5000;

let client: KvnNotifyClient | null = null;

/** The one kvn-notify client, created on first use (never during server rendering). */
export function notifyClient() {
  client ??= createClient({ baseUrl: "/api/proxy/notify", readyTimeout: READY_TIMEOUT_MS });
  return client;
}

export function pushPermission(): PushPermission {
  if (typeof window === "undefined") return "unsupported";
  if (needsInstall()) return "needs-install";
  if (!isSupported()) return "unsupported";
  return Notification.permission as Exclude<PushPermission, "unsupported" | "needs-install">;
}

// Outcomes that are the browser's answer rather than a fault: the UI explains
// them from `pushPermission()`, so they are not errors to report.
const BROWSER_ANSWERS = new Set(["permission-denied", "unsupported", "needs-install", "no-service-worker"]);

/**
 * Ask, subscribe this browser and register it, all in one.
 *
 * Must be called from a user gesture: browsers ignore a permission request
 * that did not come from a click, and kvn-notify-web asks before anything
 * else so the prompt still counts as part of it. Returns this browser's
 * endpoint, or null when the browser said no or cannot do it.
 */
export async function registerThisBrowser(): Promise<string | null> {
  try {
    const subscription = await notifyClient().subscribe();
    return subscription.endpoint;
  } catch (error) {
    if (error instanceof KvnNotifyError && BROWSER_ANSWERS.has(error.code)) return null;
    throw error;
  }
}

/** Stop this browser receiving reminders: the server forgets it and the browser drops it. */
export async function unregisterThisBrowser() {
  // Never allowed means never subscribed; nothing to undo or wait for.
  if (pushPermission() !== "granted") return;
  await notifyClient().unsubscribe();
}

/** The endpoint of this browser's subscription, for marking it in a list. */
export async function currentEndpoint() {
  if (pushPermission() !== "granted") return null;
  const registration = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), READY_TIMEOUT_MS);
    }),
  ]);
  const subscription = await registration?.pushManager.getSubscription();
  return subscription?.endpoint ?? null;
}
