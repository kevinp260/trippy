# Trippy

Trippy is a personal travel planner: everything about a trip in one place.
It is a personal product, built and run by its author.

A trip is a timeline of bookings and plans (flights, trains, buses, stays,
events, activities, restaurants, transfers and reminders), and Trippy shows the
gaps between them. Each item can carry tickets, links, a checklist and a
reminder. While the trip is on, Today puts the next thing first, with its
booking reference and directions, and the current and next trip stay readable
offline.

## Features

- **Timeline:** bookings and plans in order, with travel legs, repeating plans,
  the gaps between items and hints for missing details. Filling a gap opens the
  form filled in from the gap.
- **Items:** an "at a glance" card per item, with times in their own time zones,
  the booking reference, the ticket, a map link and a reminder.
- **Places:** saved from Google Places, map links or by hand, and reused across
  the trip.
- **Maps:** a MapLibre globe of all your trips, and a Google map that follows
  the day you are reading.
- **Now:** the app opens on the trip that matters, at today, with the next
  thing on top.
- **Sharing:** invite companions by link as editors or readers.
- **Reminders:** Web Push notifications for items.
- **Memories:** a trip's photos and videos, uploaded in the background,
  compressed in the browser, grouped by trip day, with location data removed
  from the files.
- **Search:** across trips and the bookings inside them (references, providers,
  places).
- **Also:** print, calendar export, email or Google sign-in, data export and
  account deletion.

## How it is built

```txt
Browser ──> host nginx ──> Next.js (frontend) ──> Django API (backend) ──> PostgreSQL
                                                         │
                                       workers ──────────┘ (same image, same DB)
```

| Part | Stack | Location |
|---|---|---|
| API | Python, Django, Django REST Framework, django-allauth, Simple JWT | `services/backend` |
| Web app | Next.js 15 (App Router), React 19, TypeScript, react-aria-components | `services/frontend` |
| Database | PostgreSQL | Docker volume |
| Workers | Django management commands: media processing, reminders, push delivery, account deletion | `services/backend` |
| Runtime | Docker Compose per environment, host nginx in front | `compose.*.yml`, `config/nginx/` |

- **Tokens never reach page JavaScript.** The browser only talks to Next.js.
  Django issues the JWTs, and Next.js keeps them in HttpOnly cookies and
  forwards API calls through its own routes (`/api/auth/*`, `/api/proxy/*`).
- **Files stay private.** Tickets, documents and photos belong to their trip and
  are only served to people the trip is shared with.
- **Push goes through [kvn-notify](https://pypi.org/project/kvn-notify/).**
  Reminders are queued and delivered by a worker, with retries.

The backend is split into Django apps: `accounts`, `trips`, `timeline`,
`attachments`, `sharing`, `notifications` and `common`.

## Run it locally

You need Docker with Compose.

```bash
cp .env.example .env.dev   # then fill in the values
make dev-up                # web app http://localhost:3000, API http://localhost:8000/api/v1/health/
make dev-migrate
make dev-test              # backend tests
make dev-seed              # optional: demo@example.com with a current and an upcoming trip
```

`make dev-seed` needs `DEMO_USER_PASSWORD` in `.env.dev`. The trip dates count
from the day it runs; `make dev-seed ARGS=--reset` deletes the demo user's trips
and places and creates them again from today.

Development also starts Mailpit at http://localhost:8025, which catches the
emails the app sends. `make help` lists every command for dev, staging and prod.

### Configuration

All settings come from environment variables, one file per environment:
`.env.dev`, `.env.staging` and `.env.prod`, read by the Makefile. Nothing
secret is committed; `.env.example` lists every variable with comments.

Google sign-in, Google Places and Google Maps each need their own keys
(`GOOGLE_OAUTH_*`, `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`,
`NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID`). The `NEXT_PUBLIC_*` values are built into the
web app, so changing one needs a rebuild (`make <env>-rebuild`). Restrict browser
keys to your own domains in Google Cloud.

## Checks

- Backend: `make dev-test`, or `pytest` in `services/backend`.
- Web app: `npm test` and `npm run build` in `services/frontend`.

## Documentation

| For | Read |
|---|---|
| How the app is built, area by area | [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) |
| Why things are the way they are | [`docs/decisions/`](docs/decisions/) |
| API endpoints | [`docs/API.md`](docs/API.md) |
| Look, layout and tone | [`docs/DESIGN.md`](docs/DESIGN.md) |
| Docker, environments, nginx, storage and backups | [`docs/operations/`](docs/operations/) |
| Personal data, legal pages and account deletion | [`docs/legal/`](docs/legal/) |
| Current state and rules for changing the code | [`AGENTS.md`](AGENTS.md) |

## Licence

Copyright © Kevin Piranjani. All rights reserved. The code is shared to be read;
no licence is granted to copy, modify or run it.
