# AGENTS.md

Trippy keeps everything about a trip in one place. A trip has a timeline of
bookings and plans (flights, trains, buses, stays, events, activities,
restaurants, transfers, reminders) that shows the gaps between them. Each item
can carry tickets, links, a checklist and a reminder. Places saved from Google
Places, map links or by hand are reused across the trip. Trips can be shared with
editors and readers, and Memories holds a trip's photos and videos.

The repository is the source of truth. Read this file first, then only what the
task needs:

| For | Read |
|---|---|
| How the app is built, by area | `docs/ARCHITECTURE.md` |
| Why something is the way it is | `docs/decisions/` |
| Endpoints and their behaviour | `docs/API.md` |
| Look, layout, tone, motion | `docs/DESIGN.md` |
| Why the UI was redesigned: the review from before it (history, not a to-do list) | `docs/ui-review/` |
| Docker, environments, nginx | `docs/operations/` |
| Storage, backups, media durability | `docs/operations/security-and-storage.md` |
| Personal data, legal pages, account deletion | `docs/legal/README.md` |
| Native mobile app (deferred) | `docs/mobile/` |

## Current state

Personal use and active development. Deployed to staging and production on one
server with Docker Compose behind host nginx.

Working: email/password and Google sign-in, email verification, trips and
the trip library, timeline plans with travel legs and generated
occurrences, gaps and missing-detail hints, gap actions that open the plan
form filled in from the gap, saved places and destinations, Google trip maps,
a home that opens on the trip that matters now (`/today`), one plan screen for
a trip, with the map beside it on a wide screen (a row with every day, the next thing with its booking reference,
what is still to sort, the days from today on and where you sleep), dates and
times in the browser's locale and in the zone they happen in, a
fixed vocabulary of visual cues (item type, time, gaps, booking state, missing
details; `docs/DESIGN.md` "Cues"), one component library that every screen is
built from (`components/kit/`, shown on `/design-system` in light and dark),
Add from anywhere as one sheet (a typed or pasted line read by rules in the
browser and confirmed, short forms by kind with the ticket attached on save, a
trip from where and when), items that
open over the plan on the facts at a glance (times in their own zones, the
reference with copy, Ticket / Directions / Remind me), search across trips and the
bookings inside them (references, providers, places) on `/find`, which starts with the coming
tickets and references, print, calendar export, sharing
by invite link, item reminders as Web Push through kvn-notify 1.0, the trip
in progress and the next one offline (timeline, items, Today and ticket files
kept on the device, with a notice saying when the copy was saved, cleared on
sign-out), and Memories with background upload, a photo size asked once
and kept on the device, per-plan storage quotas, capture dates read from the files, places
suggested from the timeline and confirmed once per day, a grid by trip day, and
location removed from photos and videos as they are uploaded. Any photo of a trip
can be picked as its cover; without one Trippy takes the first wide photo of a
finished trip (`0044`). Downloads run on
their own threads, take `Range`, and stop when the page is left (`0039`). A page
waits in the shape of its content, and one that was open a moment ago opens on
what it showed then (`0040`). Grids and the viewer show smaller copies that
`media_worker` makes beside each photo, whose file never changes (`0041`).
Also working: Terms acceptance, account data export, account deletion with
shared-trip transfer, and opt-in sign-out of other devices on password change.
Usage counts go to the owner's Appville town when it is configured: numbers
only, off by default (`0043`).
For development, `make dev-seed` creates a demo user with a trip in progress and
one coming up.

Known gaps:

- The API supports manual timeline reorder (`POST /trips/{id}/timeline/reorder/`)
  and timeline filters (`q`, `type`, `status`, `has_*`), but the frontend uses
  neither. Manual order is a number field under the plan form's "More".
- No "duplicate trip". No reading of booking emails or PDFs beyond a
  pasted line.
- No in-app list of reminders (UX 11).
- The UI was reworked in batches after the December 2026 review: one component
  library (`docs/decisions/0028-one-component-library.md`), one plan screen
  (`0029`) with items open over it (`0030`), Now, Trips, Add, Memories, Find
  (`0031`), adding from one sheet (`0032`), Find with the coming tickets
  (`0033`), a trip's own look before and after it (`0034`), Memories as photos
  by day (`0035`), settings, people and the account as sheets (`0036`) and a
  dark theme that follows the device (`0037`), and a small map for each trip
  with the globe over the whole screen (`0038`). What still differs from the
  mock-up: the globe is a satellite picture, not a drawing, and an item from
  before plans existed is edited in its own long form
  (`forms/timeline-item-form.tsx`).
- Storage plans have prices in settings, but no billing exists. Before there is
  any, the globe needs other pictures or a paid licence: EOX's free one is for
  non-commercial use (`0038`).
- No Redis is deployed, so the weather cache is per-process memory.
- Frontend has no lint script and no component tests. `npm test` covers the
  plain functions in `lib/` and `components/`; `npm run build` checks the rest.
- Offline: edits are not queued, Memories are not kept, and Today read offline
  on a later day is the day it was synced. Offline pages cannot be tried on
  localhost (`docs/decisions/0024-offline-current-and-next-trip.md`).
- Memories uploaded before location stripping still carry any location in
  their stored files, and have no capture date. Ticket and document
  attachments are not stripped
  (`docs/decisions/0026-memories-dates-places-no-location.md`).
- The Terms still have two bracketed fields for a lawyer (§20 liability cap,
  §21 courts). See `docs/legal/README.md`.

## Stack

- Backend: Django + Django REST Framework in `services/backend`. API under
  `/api/v1/`.
- Database: PostgreSQL in every environment.
- Frontend: Next.js 15 App Router, TypeScript, react-aria-components, Lucide
  icons, in `services/frontend`.
- Workers: `media_worker`, `reminder_worker`, `notify_worker` and
  `account_worker` are management commands run from the backend image.
- Runtime: Docker Compose for dev, staging and prod. Only nginx runs on the host.

## Rules

- The browser never calls Django directly. It goes through the Next.js routes
  (`/api/auth/*`, `/api/proxy/*`), which hold the JWTs in HttpOnly cookies.
- Keep `/api/v1/` unless a breaking change is explicitly agreed.
- The main app is the Next.js frontend. Django templates are used only for
  emails, and Django admin is for internal use only.
- Do not add versioned route trees (`/v2`). `/today` is the authenticated home;
  `/globe` and `/dashboard` only redirect.
- No secrets, domains, ports, API URLs or credentials in code; use env vars.
- Prefer simple, readable code over abstractions.
- UI follows `docs/DESIGN.md`. Build screens from `components/kit`; a part or a
  state that is missing goes into the kit first, never into a page.

## Data safety

- Never delete, reset or rewrite user data unless explicitly asked.
- No destructive database commands without explicit approval and a backup plan.
- Prefer additive migrations and keep existing fields unless a data migration is
  planned and tested.

## Personal data and legal pages

Before changing anything that touches what is collected, shared or stored, how
long it is kept, notifications, providers, authentication or account deletion,
read `docs/legal/README.md` and follow it. The Privacy Policy and Terms must
change in the same PR, with their version bumped. Those rules are as binding as
the ones in this file.

## Working in this repo

Several files are too large to read whole. Search first, then read only the
line range you need:

| File | Lines | Holds |
|---|---|---|
| `services/frontend/components/trippy/trip.tsx` | ~600 | the plan screen |
| `services/frontend/components/forms/plan-form.tsx` | ~560 | plan form; what it sends is in `plan-values.ts` |
| `services/backend/apps/timeline/serializers.py` | ~1,200 | timeline API |
| `services/frontend/components/trippy/memories.tsx` | ~550 | Memories |

## Definition of done

- Backend behaviour and permissions work where they apply, with tests:
  `make dev-test`, or `pytest` in `services/backend`.
- The frontend builds and its tests pass: `npm run build` and `npm test` in
  `services/frontend`.
- The frontend reaches the API only through the auth/proxy layer.
- Docker dev still starts.
- In the same PR, update:
  - this file's **Current state**
  - `docs/ARCHITECTURE.md` when what it describes changes
  - a decision record in `docs/decisions/` for any choice someone might later
    question
- If anything could not be run, say so in the PR.
