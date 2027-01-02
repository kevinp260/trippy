# Architecture

How Trippy is built, area by area. Open the section for the area you are
changing. The reasons behind these choices are in `docs/decisions/`, and
endpoint details are in `docs/API.md`.

## Request flow

```txt
Browser ──> host nginx ──> Next.js (frontend) ──> Django API (backend) ──> PostgreSQL
                                                         │
                                       workers ──────────┘ (same image, same DB)
```

- The browser only talks to Next.js.
  - Sign-in, sign-out, refresh and account routes are Next.js route handlers
    under `app/api/auth/`.
  - Every other API call goes through `app/api/proxy/[...path]`
    (`lib/server/backend-proxy.ts`).
- Django issues JWTs (15-minute access, 30-day rotating refresh). Next.js keeps
  them in HttpOnly cookies, so page JavaScript never sees a token. The proxy
  shares concurrent refreshes so parallel requests don't sign each other out.
- Cross-site writes to `/api/*` are refused by `Sec-Fetch-Site`: in
  `middleware.ts` for the auth routes and in the proxy itself for the rest
  (`lib/server/same-site.ts`). Never put `/api/proxy` back under middleware:
  Next then keeps only the first 10 MB of a request, and larger uploads arrive
  cut off.
- Bearer tokens still work directly against Django, for a future native
  client.
- Production and staging serve frontend and backend on localhost-bound ports
  behind host nginx (`config/nginx/`).
- Dev exposes `localhost:3000`, `localhost:8000` and `localhost:5432`.

## Backend (`services/backend`)

Settings are in `config/settings/{base,dev,staging,prod}.py`. Every value comes
from env vars; `.env.example` lists them.

| App | Owns |
|---|---|
| `accounts` | Registration, login, Google sign-in (django-allauth + simplejwt), email verification, password change/reset, `SessionCutoff`, `LegalAcceptance`, storage plans (`UserPlan`), data export, account deletion and shared-trip transfer |
| `trips` | `Trip`, owner-scoped `Place`, `TripPlace` (a place's label, category and order within a trip), `TripDestination` (route/globe stops); globe, search (across trips and their bookings, `services/search.py`), overview, dashboard, map-data, weather, storage and calendar endpoints |
| `timeline` | `TimelinePlan` (the booking), `TravelLeg`, `TimelineItem` (the moments shown on the timeline), `TimelineOccurrencePlacement`, `TimelineItemLink`, `ChecklistItem`; ordering, gaps, warnings, Today |
| `attachments` | `TimelineItemAttachment` (tickets and documents on a plan or item), `MediaAsset` (Memories) and the media processing queue |
| `sharing` | `TripMembership` (reader/editor), `TripShareLink` (invite links, 24-hour expiry) |
| `notifications` | `ItemReminder` and the reminder worker; delivery is kvn-notify |
| `common` | UUID/timestamp base model, error format, permissions, health check, URL root |

Public models use UUID primary keys with `created_at` and `updated_at`.
Validation errors come back as `{"detail": "Validation failed.", "errors": {...}}`.

### Plans, items and the timeline

- A **plan** is what was booked. Its type is one of flight, train, bus, hotel,
  event, activity, restaurant, transport, reminder or custom. The type guides
  labels and suggested fields; it never blocks input. Almost every field is
  optional.
- A plan's title is generated from its endpoints; a travel plan without its
  own reads them from its legs, first origin to last destination, and one that
  comes back is a return (`docs/decisions/0018-travel-plans-are-titled-by-their-legs.md`).
- `services/plan_sync.py` turns each plan into the **timeline items** it
  implies:
  - departure and arrival for each travel leg
  - check-in and check-out for a hotel
  - a single event for everything else
- `TimelineOccurrencePlacement` lets a user pin a generated moment before or
  after another item when there are no times to order by.
- The services in `apps/timeline/services/` each own one job:
  - `timeline_ordering.py` orders items: be-there-by, then start, then end,
    then manual order, then creation time. Hotel windows (`hotel_windows.py`)
    order a stay with no exact time but never count as committed moments.
  - `gap_calculator.py` labels each gap as `tight` (under 1 h), `manageable`
    (1 to 3 h), `free_time` (over 3 h) or `overnight`.
    It only knows the clock. The plan page drops a tight gap with no way to go
    in it (`components/trippy/tight-gap.ts`), such as a taxi from the hotel.
  - `warnings.py` produces missing-detail suggestions and tight-gap warnings,
    each tied to its item so a reader can narrow them to a window. These are
    hints, never validation errors.
  - `today.py` builds the Today view: the items on a day, the stay whose
    check-in and check-out cover it (`find_current_lodging`), and which items
    fall in a window of days (`items_in_window`, used for Today's alerts on
    the day and the next). See `docs/decisions/0016-today-shows-the-stay-and-near-alerts.md`.
    `find_current_city` names the town you are in from the latest arrival or
    placed moment up to now (`docs/decisions/0020-trip-mode-next-thing-first.md`).
  - `transfer_labels.py` names a transfer's two ends.

### Places

- A `Place` belongs to the trip owner, and `TripPlace` attaches it to a trip.
  `apps/trips/services/places.py`:
  - reuses a place by provider ID
  - reuses a custom place only on a high-confidence name/coordinate match
- Users create places mostly inline while editing a plan, from four sources:
  - an existing place
  - Google Places, only once somebody asks for it
  - a pasted map link (parsed without a network call by
    `apps/timeline/services/maps.py`)
  - manual entry

  Text-only locations stay valid.
- Destinations are suggested from located endpoints
  (`destination-candidates`) and are only created when the user confirms.
- A place's timezone is resolved from its coordinates
  (`services/timezones.py`).

### Memories and attachments

- Files are private.
  - They are served only through authenticated download endpoints, with
    permission checks against the trip.
  - They are stored on the local media volume, or in a private S3-compatible
    bucket when `USE_S3_STORAGE=true`. See
    `docs/operations/security-and-storage.md`.
  - `apps/attachments/downloads.py` sends them: whole or the part asked for
    (`Range`), reading from storage only what it sends. Gunicorn runs threads,
    so a long download never holds up a data request. A page cancels its photos
    and videos when it is left (`kit/use-media.ts`). See
    `docs/decisions/0039-media-never-holds-the-app.md`.
- A `MediaAsset` belongs to a trip.
  - It can be tagged with one of the trip's places.
  - It records who uploaded it.
  - A photo can be picked as the trip's cover (`Trip.cover_media`,
    `components/trippy/trip-cover.tsx`). See
    `docs/decisions/0044-people-pick-the-cover.md`.
- The browser decides what is stored (`lib/media-images.ts`): the original,
  or a Balanced or Space saver WebP encoded through a canvas. The server stores
  those bytes and marks photos ready on arrival. `media_worker` only finishes
  rows queued before that change (records dimensions, marks them ready); it
  no longer re-encodes. Processing states are pending, processing, ready and
  failed.
- `media_worker` then makes smaller copies of each photo beside the file
  (`apps/attachments/copies.py`): `small` for grids, `screen` for the viewer.
  A video's `small` comes from the first browser that draws it
  (`lib/video-poster.ts`). `lib/media-url.ts` picks the size. See
  `docs/decisions/0041-small-copies-of-photos.md`.
- The browser reads when each file was taken (`lib/media-metadata.ts`: EXIF
  date and offset, or the MP4/MOV creation time) and sends it as
  `captured_at`. Location is never read.
- Before storing, the server blanks any location in the file
  (`apps/attachments/location.py`), in place, so the length does not change.
- The Memories page (`components/trippy/memories.tsx`, helpers in
  `memory-days.ts`) groups by trip day in the trip's time zone, suggests each
  photo's place from the timeline item running when it was taken, and asks for
  one confirm per day, on the day itself. Files go to the queue as they are
  picked; the size photos are kept at is asked once and stays on the device
  (`photo-size.tsx`).
- See `docs/decisions/0026-memories-dates-places-no-location.md` and
  `0035-memories-are-photos-first.md`.
- Storage is limited per trip and per account by the plan in
  `settings.STORAGE_PLANS`, with optional per-user and per-trip overrides.

### Sharing and permissions

- The owner manages everything.
- Editors can change trip content. Readers can only read.
- Joining is by an invite link that sets the role and expires after 24 hours.
- Attachments and media need the same access as their trip.

### Reminders

- A user sets an `ItemReminder` on a timeline item.
- `reminder_worker` (`send_due_reminders`) hands due reminders to kvn-notify as
  the `trip.item_reminder` type, push only.
- `notify_worker` delivers them.
- Device subscription, the VAPID key and test pushes are kvn-notify's own
  routes under `/api/v1/notify/`.

### Accounts and legal

- Terms acceptance is a blocking gate and the Privacy Policy is a notice. Both
  are versioned in `settings.LEGAL_DOCUMENTS`.
- Account deletion is scheduled, runs in `account_worker`, and can be
  cancelled until it runs. Exports run in the same worker.
- `account_worker` also deletes the hour-old hashes that Usage counts keeps, so
  they go even when it is switched off.
- The full rules are in `docs/legal/README.md`.

### Usage counts

- `appville` (a wheel in `services/backend/vendor`) counts requests by route
  pattern, sign-ups, active and total users, and new trips, plans, memories and
  joins (`APPVILLE` in settings). A thread in the backend sends only those
  numbers to the owner's Appville hub.
- Off unless `APPVILLE_URL` and `APPVILLE_KEY` are set, and always off in tests.
- Why, and what each event means:
  `docs/decisions/0043-counts-for-the-owners-town.md`.

### Weather

- `apps/trips/services/weather.py` calls Open-Meteo from the backend.
- Results are cached for `WEATHER_CACHE_SECONDS` and never stored.
- No location or a provider error returns an explicit state, never made-up
  conditions.

## Frontend (`services/frontend`)

Next.js 15 App Router, TypeScript, react-aria-components and Lucide. Forms use
plain React state; there is no form library.

| Path | Holds |
|---|---|
| `app/` | Routes (below), `api/auth/*` and `api/proxy/*` route handlers, `globals.css` |
| `components/kit/` | The component library, imported from `index.ts`: the tokens (`tokens.css`, light and dark), buttons, badges, fields, dates, selects, sheets, menus, toasts, rows, tiles, cues and the plan's parts. `land.json` is the world's outlines for the small maps of trips, made by `scripts/make-land.mjs`. `catalog.tsx` is the `/design-system` page. See `docs/DESIGN.md` "The library" |
| `components/layout/` | The frame: `shell.tsx` (rail, phone tabs, notices, the Add sheet), `page-heading.tsx` (a page's title, way back and actions), `split.tsx` (a column with a map beside it), `sheet-params.tsx`, sign-in state |
| `components/trippy/` | Page components (`trip.tsx`, `memories.tsx`, `today.tsx`, `trips.tsx`, `profile-*.tsx`, …), each with a small stylesheet that only places kit parts, and `next-up.tsx`, the card for the next thing |
| `components/public/`, `components/auth/` | Signed-out pages: header and footer, `EntryScreen` (log-in, invites, passwords) and the landing |
| `components/trippy/maps/` | MapLibre globe and Google trip map adapters, each loaded on demand |
| `components/forms/` | Plan form (`plan-form.tsx`) and what it reads and sends (`plan-values.ts`), a new trip, trip settings, the place field with Google search, place dialog, time zone field, `attach-ticket.ts` (saves a form's ticket to a plan) |
| `components/upload/` | Background upload queue for Memories |
| `lib/` | `read-plan.ts` (a typed line as a plan, tested in `read-plan.test.mjs`), API client (`api/client.ts`), server-side proxy and cookies (`server/`), formatters (on-screen dates use `DISPLAY_LOCALE`, the browser's locale), timezones, push (`push.ts` via kvn-notify-web), offline copies (`offline.ts`: cache names, clearing, "shown from the device") |
| `components/pwa/` | Service worker registration and the offline sync (`offline-sync.tsx`) |
| `content/legal/` | Privacy Policy and Terms, rendered at `/privacy` and `/terms` |
| `public/sw.js` | Service worker: shell and static caching, offline copies of the current and next trip, push display |

### Routes

- `/`: sign-in/register landing. Signed-in users go to `/today`.
- `/login`, `/register`, `/auth/forgot-password`, `/auth/reset-password/[key]`,
  `/auth/verify-email/[key]`, `/verify-email-required`: account entry.
- `/today`: Now, the home. The trip under way, or the next to start, on the
  same screen as `/trips/[tripId]`.
- `/trips`: the globe, then every trip: now and next, without dates, by year.
  `?open=globe` lays the globe over the whole screen (`trips-globe.tsx`,
  `docs/decisions/0038-each-trip-shows-its-own-coast.md`).
- `/find`: search across trips and the bookings inside them
  (`GET /trips/search/`). A booking opens over its trip. Before anything is
  typed it lists coming tickets and references (`coming-tickets.tsx`), also
  offline.
- `/globe` and `/dashboard` only redirect
  (`docs/decisions/0031-now-trips-add-memories-find.md`).
- `/trips/[tripId]/edit`: leads to `?open=details` over the trip.
- `/trips/[tripId]`: the plan (`docs/decisions/0029-one-plan-screen.md`). A row
  with every day of the trip, the next thing, what is still to sort, then the
  days with their gaps, the present and where you sleep. While the trip is on
  it opens at today with earlier days folded. Above 1080 px the map stands
  beside it and shows the day being read; below that `?open=map` lays it over
  the plan. `?open=trip` holds everything else about the trip, and `?open=cover`
  its photos to pick the cover from. `trip.tsx` is the
  screen, `plan-data.ts` turns items into
  days, nights and gaps, `trip-places.tsx` holds destinations and places, `to-sort.ts`
  works out what a coming trip still needs, and `trip-after.tsx` shows a
  finished one in pictures.
- `?open=add` on any page: Add, a sheet of the shell (`add-sheet.tsx`,
  `docs/decisions/0032-add-in-one-line.md`). `kind` opens a form, or `trip` a
  new trip; `date` is the day it was opened on; `after` and `before` are the
  items either side of a gap. `/trips/new` and
  `/trips/[tripId]/timeline/new` only redirect to it.
- `/trips/[tripId]/timeline/[itemId]`: leads to the trip with the item open.
  An item is a sheet over the plan (`item-sheet.tsx`, `at-a-glance.tsx`),
  opened by `?item=<id>` on the trip or Today
  (`docs/decisions/0030-items-open-over-the-trip.md`). `lib/sheet-url.ts`
  opens and closes sheets through the address, `SheetParams` reads it.
- `/trips/[tripId]/memories`, `/memories`: trip media, by day, with the trips as
  chips and places as a filter. `/memories` opens the current trip.
- `/trips/[tripId]/print`: printable itinerary.
- `/trips/[tripId]/sharing`: leads to `?open=people`, invite links and members
  (owner).
- `/share/[token]`: accept an invite. Signed out, it sends people to log in or
  register with `next` set, and the two forms keep `next` when you switch
  between them.
- `/profile`: account. Each part is a sheet
  (`?open=name|password|reminders|photos|data`), which
  `/profile/{details,password,notifications,data}` lead to.
- `/privacy`, `/terms`: public, no sign-in.
- `/design-system`: the component library on one page, development only,
  on the palette the device is set to.

### Offline

The trip in progress and the next one open without a connection
(`docs/decisions/0024-offline-current-and-next-trip.md`).

- `components/pwa/offline-sync.tsx` copies them into Cache Storage: one
  `trippy-offline-trip-<id>` cache per trip (trip page data, Today's
  dashboard, every item, plan and reminder, ticket and booking files, the trip
  page) and `trippy-offline-account` (trip list, notification
  settings, `/today`, `/trips`, `/find`). Each copy carries
  `X-Trippy-Synced-At`. It runs after start-up, on reconnect and when the app
  comes to the front, at most every 30 minutes, and fetches the pages' static
  files so the worker caches them.
- `public/sw.js` is network-first for that fixed list of reads
  (`OFFLINE_API`). Online, it refreshes a copy the device already holds; on a
  network failure it answers from the device. A 401 clears every copy; a 403
  or 404 drops the trip (or the one file); copies older than 30 days are never
  served. Navigations fall back to the device copy of that page, then the trip
  library. Other `/api/` requests are not touched.
- `lib/api/client.ts` reports each proxied GET to `lib/offline.ts`; a response
  with the stamp came from the device, and the shell's notice says when it was
  saved.
- Sign-out, a fresh sign-in, a 401 (`auth-provider.tsx`) and a scheduled
  deletion (`offline-sync.tsx`) clear the copies.
- On localhost the worker skips page and static caching, so offline pages can
  only be tried under another host name.

### Navigation and layout

- Phones (≤640px) have a tab bar along the bottom, everything wider a rail:
  Now, Trips, Add, Memories, Find.
- Above 1080 px a trip and the list of trips have a map or the globe beside
  them (`Split`).
- The details are in `docs/DESIGN.md`.

## Deployment

- One Compose file per environment (`compose.{dev,staging,prod}.yml`).
- Services:
  - `db`, `backend`, `frontend`
  - workers: `media_worker`, `reminder_worker`, `notify_worker`,
    `account_worker`
  - `db_backup` (staging and prod)
  - `mailpit` (dev)
- `make help` lists the commands.
- Details, including networks, ports, nginx, backups and retention, are in
  `docs/operations/`.
