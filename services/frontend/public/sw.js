// v7: the new Trippy icon; the files under /pwa/ are kept until this name changes.
// v6: a plan item opens over its trip, so its own address leads there offline
// too, and only the trip's page is kept on the device.
const CACHE_NAME = "trippy-shell-v7";
const APP_SHELL = [
  "/",
  "/today",
  "/trips",
  "/find",
  "/manifest.webmanifest",
  "/pwa/trippy-mark.svg",
  "/pwa/trippy-maskable.svg",
  "/pwa/icon-192.png",
  "/pwa/icon-512.png",
  "/pwa/maskable-192.png",
  "/pwa/maskable-512.png",
  "/pwa/apple-touch-icon.png",
];
const SHELL_PAGES = new Set(["/", "/today", "/trips", "/find"]);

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

// --- Offline trips ----------------------------------------------------------
// The app (lib/offline.ts) copies the trip in progress and the next one into
// caches named `trippy-offline-*`: one per trip, and one for the account-wide
// pieces (the trip list). Everything it stores carries the moment it was
// synced. This worker only reads those copies when the network fails, keeps
// the ones a page fetches fresh, and throws them away when the answer says the
// reader no longer may see them. The names and limits below must match
// lib/offline.ts. See docs/decisions/0024-offline-current-and-next-trip.md.
const OFFLINE_PREFIX = "trippy-offline-";
const SYNCED_HEADER = "X-Trippy-Synced-At";
// Nothing older is served or kept: the sign-in it was fetched under has
// expired by then (the refresh cookie lasts 30 days).
const OFFLINE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

// The reads a trip, an item page, Today and a ticket need. Nothing else under
// /api/ is touched by this worker, so uploads, exports and media (which use
// Range requests) behave exactly as before.
const OFFLINE_API = [
  /^\/api\/proxy\/trips\/globe\/$/,
  /^\/api\/proxy\/trips\/[^/]+\/(overview|map-data|destination-candidates|timeline|places|weather|dashboard)\/$/,
  /^\/api\/proxy\/timeline-items\/[^/]+\/(reminder\/)?$/,
  /^\/api\/proxy\/timeline-plans\/[^/]+\/$/,
  /^\/api\/proxy\/attachments\/[^/]+\/download\/$/,
  /^\/api\/proxy\/notifications\/settings\/$/,
];
const TRIP_SCOPED = /^\/api\/proxy\/trips\/([^/]+)\/(overview|map-data|destination-candidates|timeline|places|weather|dashboard)\/$/;
const ITEM_PAGE = /^\/trips\/([^/]+)\/timeline\/([^/]+)$/;
const ATTACHMENT = /^\/api\/proxy\/attachments\/[^/]+\/download\/$/;

function isOfflineApi(pathname) {
  return OFFLINE_API.some((pattern) => pattern.test(pathname));
}

async function offlineCaches() {
  const keys = await caches.keys();
  return keys.filter((key) => key.startsWith(OFFLINE_PREFIX));
}

async function clearOffline() {
  const keys = await offlineCaches();
  await Promise.all(keys.map((key) => caches.delete(key)));
}

function isFresh(response) {
  const syncedAt = Date.parse(response.headers.get(SYNCED_HEADER) || "");
  return Number.isFinite(syncedAt) && Date.now() - syncedAt < OFFLINE_MAX_AGE_MS;
}

/**
 * The copy on this device, if there is a fresh one. A ticket is the same file
 * whether it was asked for inline or as a download, so its query is ignored;
 * a navigation ignores it too. Anything past its age is deleted on the way.
 */
async function findOnDevice(request, ignoreSearch) {
  for (const key of await offlineCaches()) {
    const cache = await caches.open(key);
    const response = await cache.match(request, { ignoreSearch, ignoreVary: true });
    if (!response) continue;
    if (isFresh(response)) return response;
    await cache.delete(request, { ignoreSearch, ignoreVary: true });
  }
  return null;
}

/** Replaces a copy the device already holds; never adds one. */
async function refreshOnDevice(request, response) {
  for (const key of await offlineCaches()) {
    const cache = await caches.open(key);
    if (!(await cache.match(request, { ignoreVary: true }))) continue;
    const headers = new Headers(response.headers);
    headers.delete("Vary");
    headers.set(SYNCED_HEADER, new Date().toISOString());
    const body = await response.blob();
    await cache.put(request.url, new Response(body, { status: response.status, statusText: response.statusText, headers }));
    return;
  }
}

/** The server said no: forget what it said no to. */
async function forgetOnDevice(url) {
  const trip = url.pathname.match(TRIP_SCOPED);
  if (trip) {
    await caches.delete(`${OFFLINE_PREFIX}trip-${trip[1]}`);
    return;
  }
  for (const key of await offlineCaches()) {
    const cache = await caches.open(key);
    await cache.delete(url.href, { ignoreSearch: ATTACHMENT.test(url.pathname), ignoreVary: true });
  }
}

function handleOfflineApi(event, url) {
  const { request } = event;
  event.respondWith(
    fetch(request).then(
      (response) => {
        if (response.status === 401) {
          // The session is over, so is everything synced under it.
          event.waitUntil(clearOffline());
        } else if (response.status === 403 || response.status === 404) {
          event.waitUntil(forgetOnDevice(url));
        } else if (response.status === 200 && !ATTACHMENT.test(url.pathname)) {
          // Attachments never change under the same id; no need to rewrite them.
          event.waitUntil(refreshOnDevice(request, response.clone()));
        }
        return response;
      },
      async (error) => {
        const saved = await findOnDevice(request, ATTACHMENT.test(url.pathname));
        if (saved) return saved;
        throw error;
      },
    ),
  );
}

async function handleNavigation(event) {
  const { request } = event;
  try {
    const response = await fetch(request);
    if (response.status === 200) {
      const url = new URL(request.url);
      if (SHELL_PAGES.has(url.pathname) && !url.search) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(url.pathname, copy)));
      }
      event.waitUntil(refreshOnDevice(request, response.clone()));
    }
    return response;
  } catch (error) {
    // What a reminder opens. The server would send it on to the trip.
    const item = ITEM_PAGE.exec(new URL(request.url).pathname);
    if (item && item[2] !== "new") return Response.redirect(`/trips/${item[1]}?item=${item[2]}`);
    return (await findOnDevice(request, true))
      || (await caches.match(request, { ignoreSearch: true, ignoreVary: true, cacheName: CACHE_NAME }))
      || (await caches.match("/trips", { cacheName: CACHE_NAME }))
      || (await caches.match("/", { cacheName: CACHE_NAME }))
      || Response.error();
  }
}

// --- Lifecycle and fetch ----------------------------------------------------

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
          // Old shell versions go; the synced trips are the app's to manage.
          .filter((key) => key !== CACHE_NAME && !key.startsWith(OFFLINE_PREFIX))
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
  if (url.origin !== self.location.origin) {
    return;
  }

  if (url.pathname.startsWith("/api/")) {
    if (isOfflineApi(url.pathname) && !request.headers.has("Range")) {
      handleOfflineApi(event, url);
    }
    return;
  }

  if (request.mode === "navigate") {
    if (DEV) {
      return;
    }
    event.respondWith(handleNavigation(event));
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
