# 0024 — The trip in progress and the next one work offline

- **Status:** Accepted; item pages are not copied since 0030, only their data
- **Date:** 2026-11-06

## Context

The service worker cached only the app shell and static files; every `/api/`
call and every ticket needed the network (issue #17, UX upgrade #23). At an
airport, on a train or abroad without data, the timeline and the boarding
pass are exactly what you open, and they did not load. Kevin agreed to
offline caching on 3 November 2026, on condition that the Privacy Policy says
what is stored on the device and how it is cleared.

## Decision

- **What is kept:** the trip in progress, if there is one, and the next trip to
  start (`offlineTrips` in `components/trippy/data.ts`). For each:
  - the trip page's data (overview, timeline, map data, places, destination
    candidates, weather) and Today's dashboard for it
  - every item and plan on its timeline, and each item's reminder
  - ticket files: the primary ticket and attachments typed **ticket** or
    **booking**
  - the pages themselves (trip page and each item page) and the JavaScript
    they need

  Plus, for the account: the trip list (which every trip page and Today start
  from), notification settings, and the `/globe`, `/today` and `/trips` pages.
- **What is not kept:** Memories (photos and videos), passport copies, maps and
  other attachments, other trips, search, and anything that changes data.
  Edits need a connection; the app does not queue them.
- **How:** the app copies these into Cache Storage in the background
  (`components/pwa/offline-sync.tsx`), one cache per trip plus one for the
  account, each copy stamped with when it was saved. It runs a few seconds
  after the app opens, when the connection returns and when the app comes to
  the front, at most every 30 minutes. The service worker (`public/sw.js`) is
  network-first for exactly those reads: it answers from the device only when
  the network fails, and refreshes a copy whenever a page fetches it online.
  Everything else under `/api/` is untouched.
- **Saying it is a copy:** a response from the device carries its stamp; the
  shell shows "Offline. Showing the copy saved on this device on …" above the
  page, and "Back online" with a Refresh button once the connection returns.
  It never refreshes by itself.
- **Clearing.** Copies are removed:
  - on sign-out (the Log out dialog says so), on a fresh sign-in, and when the
    session is found to have ended (any 401)
  - when the account is scheduled for deletion
  - for one trip, when the server answers 403 or 404 for it (access lost, trip
    deleted), or when it is no longer the current or next trip
  - for items deleted since the last sync
  - when the last sync is 30 days old, matching the refresh cookie: by then the
    sign-in it was fetched under has expired. Both the app and the worker
    enforce this.
  - when another account syncs on the same browser
- **Not on localhost:** the worker still skips page and static caching on
  localhost (see the comment in `sw.js`), so offline pages can only be tried on
  another host name. The API copies work everywhere.

## Alternatives

Not recorded.

## Consequences

- With the network off, the current trip's timeline, its items, Today and a
  ticket open on a phone that has opened Trippy online in the last 30 minutes
  to 30 days.
- A sync is roughly three requests per item plus the trip-level reads; at
  personal scale that is acceptable. Ticket files are fetched once, as a file
  never changes under the same id.
- Today's dashboard is worked out by the server for the day it was synced. Read
  offline the next day, it is the previous day's answer, under a notice saying
  when it was saved.
- Copies of a trip can stay on a device until one of the clearing events
  above; someone who loses access while offline still sees the copy until the
  device next reaches the server. The Privacy Policy (section 13) says this.
- Opening a page that is not kept, offline, falls back to the trip library
  (from the device), not to an error.
- Data on the device is in the browser's Cache Storage, which the browser may
  also evict under storage pressure.
