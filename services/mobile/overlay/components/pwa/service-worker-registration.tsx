"use client";

/**
 * No-op in the native build.
 *
 * A service worker inside a Capacitor WebView caches `https://localhost`, which
 * survives app updates and will happily serve the previous bundle to a user who
 * just installed a new version. The native shell already ships its assets
 * locally, so there is nothing for a worker to add here.
 */
export function ServiceWorkerRegistration() {
  return null;
}
