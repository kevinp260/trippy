// v4: the fetch handler changed. The bump is what makes `activate` drop the
// v3 cache, which on a development machine holds chunks from whichever
// build happened to install the worker first.
const CACHE_NAME = "trippy-shell-v4";
const APP_SHELL = [
  "/",
  "/today",
  "/trips",
  "/manifest.webmanifest",
  "/pwa/trippy-mark.svg",
  "/pwa/trippy-maskable.svg",
  "/pwa/icon-192.png",
  "/pwa/icon-512.png",
  "/pwa/maskable-192.png",
  "/pwa/maskable-512.png",
  "/pwa/apple-touch-icon.png",
];

/**
 * Development serves a different file from the same URL on every rebuild, so
 * the caching below is not just useless there but actively wrong: a cache-first
 * `/_next/` chunk pins one build's JavaScript against another build's HTML, and
 * the page wedges half-hydrated. Precaching the shell is no better — it fires a
 * compile of `/`, `/today` and `/trips` the moment the worker installs.
 *
 * Both are skipped on localhost. Push is not: reminders need a registered
 * worker, and testing them in development is the whole point of having one.
 */
const DEV = self.location.hostname === "localhost" || self.location.hostname === "127.0.0.1";

self.addEventListener("install", (event) => {
  if (DEV) {
    event.waitUntil(self.skipWaiting());
    return;
  }
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      ),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) {
    return;
  }

  if (request.mode === "navigate") {
    if (DEV) {
      return;
    }
    event.respondWith(
      fetch(request).catch(() => caches.match("/trips") || caches.match("/")),
    );
    return;
  }

  const isStaticAsset =
    url.pathname.startsWith("/_next/static/")
    || url.pathname.startsWith("/pwa/")
    || /\.(png|svg|jpg|jpeg|webp|gif|ico|css|js)$/.test(url.pathname);

  if (!isStaticAsset || DEV) {
    return;
  }

  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }

      return fetch(request).then((networkResponse) => {
        if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== "basic") {
          return networkResponse;
        }

        const responseClone = networkResponse.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(request, responseClone);
        });
        return networkResponse;
      });
    }),
  );
});

// --- Reminders ------------------------------------------------------------
// The payload is kvn-notify's (title, body, url, tag, icon, badge); the
// reminder text comes from apps/notifications/services/reminders.py. A push
// event must show a notification: browsers permit `userVisibleOnly` pushes
// only, and silently swallowing one costs the site its permission.

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (error) {
    payload = {};
  }

  const title = payload.title || "Trippy";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body || "Something on your trip is coming up.",
      icon: payload.icon || "/pwa/icon-192.png",
      // A white symbol on transparent: Android's status bar shows only the shape.
      badge: payload.badge || "/pwa/badge-96.png",
      // Tagged per reminder so re-sending replaces rather than stacks.
      tag: payload.tag || "trippy-reminder",
      data: { url: payload.url || "/today" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/today";

  // Reuse a tab that is already open rather than stacking another copy of the
  // app, which is what happens if you just call openWindow every time.
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (new URL(client.url).origin === self.location.origin && "focus" in client) {
          if ("navigate" in client) {
            return client.navigate(target).then((navigated) => navigated && navigated.focus());
          }
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});
