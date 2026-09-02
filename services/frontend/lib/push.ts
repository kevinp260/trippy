/**
 * Getting this browser subscribed to Web Push, and reporting honestly when it
 * cannot be.
 *
 * Four states matter and the UI has to say something different for each:
 * unsupported (no service worker or no Push API — every iOS browser before
 * 16.4, and any page not on a secure origin), `default` (never asked),
 * `granted`, and `denied`. `denied` is the one that bites: the browser will
 * not prompt again, so a button that calls `requestPermission()` does nothing
 * at all and the person is left tapping it.
 */

export type PushPermission = "unsupported" | "default" | "granted" | "denied";

export type PushSubscriptionPayload = {
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string;
};

export function pushSupported() {
  return (
    typeof window !== "undefined"
    && "serviceWorker" in navigator
    && "PushManager" in window
    && "Notification" in window
  );
}

export function pushPermission(): PushPermission {
  if (!pushSupported()) return "unsupported";
  return Notification.permission as Exclude<PushPermission, "unsupported">;
}

/**
 * The key has to reach `pushManager.subscribe` as raw bytes.
 *
 * VAPID keys travel as base64url, which is standard base64 with two characters
 * swapped and the padding dropped — `atob` rejects it as-is.
 */
function applicationServerKey(base64Url: string) {
  const padding = "=".repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) {
    bytes[index] = raw.charCodeAt(index);
  }
  return bytes;
}

function encodeKey(subscription: globalThis.PushSubscription, name: "p256dh" | "auth") {
  const key = subscription.getKey(name);
  if (!key) return "";
  return window.btoa(String.fromCharCode(...new Uint8Array(key)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/**
 * Ask, if asking is still possible.
 *
 * Must be called from a user gesture — browsers ignore a permission request
 * that did not come from a click, which is why this hangs off the reminder
 * button rather than running on page load.
 */
export async function requestPushPermission(): Promise<PushPermission> {
  if (!pushSupported()) return "unsupported";
  if (Notification.permission !== "default") {
    return Notification.permission as Exclude<PushPermission, "unsupported">;
  }
  return (await Notification.requestPermission()) as Exclude<PushPermission, "unsupported">;
}

/**
 * The current subscription for this browser, subscribing if there is none.
 *
 * Returns null when permission is missing or push is unavailable, so callers
 * decide what to say rather than catching an exception to find out.
 */
export async function ensureSubscription(vapidPublicKey: string) {
  if (!pushSupported() || Notification.permission !== "granted" || !vapidPublicKey) {
    return null;
  }

  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  if (existing) return existing;

  return registration.pushManager.subscribe({
    // Required by every browser: a push that shows nothing is not allowed, and
    // asking for silent pushes is refused outright.
    userVisibleOnly: true,
    applicationServerKey: applicationServerKey(vapidPublicKey),
  });
}

export function subscriptionPayload(
  subscription: globalThis.PushSubscription,
): PushSubscriptionPayload {
  return {
    endpoint: subscription.endpoint,
    p256dh: encodeKey(subscription, "p256dh"),
    auth: encodeKey(subscription, "auth"),
    user_agent: typeof navigator === "undefined" ? "" : navigator.userAgent.slice(0, 255),
  };
}

/** The endpoint of this browser's subscription, for marking it in a list. */
export async function currentEndpoint() {
  if (!pushSupported()) return null;
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  return subscription?.endpoint ?? null;
}

/** Drop this browser's subscription locally. The server row is deleted separately. */
export async function unsubscribeHere() {
  if (!pushSupported()) return;
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  await subscription?.unsubscribe();
}
