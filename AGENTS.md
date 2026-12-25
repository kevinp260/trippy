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
| UI review, the new direction (Now first) and its batches | `docs/ui-review/` |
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
the MapLibre globe home (`/globe`), trip mode (Today as Next up with the
booking reference, Tonight, Today, Tomorrow and today's places; on a phone,
the trip page opening on Next up and a "now" bar on the globe), a countdown
on Today before a trip starts, dates and times in the browser's locale, a
fixed vocabulary of visual cues (item type, time, gaps, booking state, missing
details; `docs/DESIGN.md` "Cues") shown on `/design-system` in light and dark,
an add form that starts from the type and fills the date, currency and gap
ends in (with the ticket file and link attached on save), an item page that
opens on one "At a glance" card (times in their own zones, the reference with
copy, Ticket / Map / Directions / Remind me), search across trips and the
bookings inside them (references, providers, places) from the top bar or the
phone header, print, calendar export, sharing
by invite link, item reminders as Web Push through kvn-notify 1.0, the trip
in progress and the next one offline (timeline, items, Today and ticket files
kept on the device, with a notice saying when the copy was saved, cleared on
sign-out), and Memories with background upload, compression chosen in the
browser, per-plan storage quotas, capture dates read from the files, places
suggested from the timeline and confirmed once per day, a grid by trip day, and
location removed from photos and videos as they are uploaded.
Also working: Terms acceptance, account data export, account deletion with
shared-trip transfer, and opt-in sign-out of other devices on password change.

Known gaps:

- The API supports manual timeline reorder (`POST /trips/{id}/timeline/reorder/`)
  and timeline filters (`q`, `type`, `status`, `has_*`), but the frontend uses
  neither. Manual order is a number field under the plan form's "More
  details".
- No "duplicate trip". No parsing of booking emails or PDFs.
- No in-app list of reminders, so the top bar has no notifications button
  until there is one (UX 11).
- The cue components (`components/trippy/cues.tsx`) are used by Today, the
  trip page's Next up card and the item page's At a glance card only; the
  other pages adopt them in their UX issues (#19 to #21). The trip page's
  guide strip still shows a bare count of missing details.
- A dark palette is defined for every token but the app does not switch to it.
  Rules that hard-code `white` or `rgba(...)` need tokens first.
- White text on the primary fill measures 4.0:1, under AA for small text.
- Storage plans have prices in settings, but no billing exists.
- No Redis is deployed, so the weather cache is per-process memory.
- Frontend has no lint or test script; `npm run build` is the only check.
- Offline: edits are not queued, Memories are not kept, and Today read offline
  on a later day is the day it was synced. Offline pages cannot be tried on
  localhost (`docs/decisions/0024-offline-current-and-next-trip.md`).
- Memories uploaded before location stripping still carry any location in
  their stored files, and have no capture date. Ticket and document
  attachments are not stripped
  (`docs/decisions/0026-memories-dates-places-no-location.md`).
- Unused frontend components are still in the tree:
  `components/trips/sharing-panel.tsx`, `components/backend-status.tsx`,
  `components/ui/info-row.tsx`, `components/ui/empty-state.tsx`,
  `components/ui/status-badge.tsx`.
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
- Do not add versioned route trees (`/v2`). `/globe` is the authenticated home;
  `/dashboard` only redirects there.
- No secrets, domains, ports, API URLs or credentials in code; use env vars.
- Prefer simple, readable code over abstractions.
- UI follows `docs/DESIGN.md`: calm, compact, 8px radius, semantic tokens,
  shared components rather than page-local copies.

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
| `services/frontend/components/trippy/styles.module.css` | ~5,000 | page styles |
| `services/frontend/app/globals.css` | ~3,700 | global styles and tokens |
| `services/frontend/components/trippy/ui.module.css` | ~2,500 | shared component styles |
| `services/frontend/components/trippy/trip.tsx` | ~1,700 | trip page and timeline |
| `services/frontend/components/forms/timeline-plan-form.tsx` | ~1,600 | booking/plan form |
| `services/frontend/components/trippy/ui.tsx` | ~1,400 | shell, navigation, shared UI |
| `services/backend/apps/timeline/serializers.py` | ~1,200 | timeline API |
| `services/frontend/components/trippy/memories.tsx` | ~1,000 | Memories |

## Definition of done

- Backend behaviour and permissions work where they apply, with tests:
  `make dev-test`, or `pytest` in `services/backend`.
- The frontend builds: `npm run build` in `services/frontend`.
- The frontend reaches the API only through the auth/proxy layer.
- Docker dev still starts.
- In the same PR, update:
  - this file's **Current state**
  - `docs/ARCHITECTURE.md` when what it describes changes
  - a decision record in `docs/decisions/` for any choice someone might later
    question
- If anything could not be run, say so in the PR.
