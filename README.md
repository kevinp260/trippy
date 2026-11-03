# Trippy

Trippy keeps everything about a trip in one place: a timeline of flights,
trains, stays, events and other bookings, with the gaps between them; tickets,
links and checklists on each item; places saved from Google Places to reuse
across the trip; sharing with travel companions; reminders; and Memories for the
trip's photos and videos.

Django REST API (`services/backend`), Next.js frontend (`services/frontend`) and
PostgreSQL, all run with Docker Compose.

## Run locally

```bash
cp .env.example .env.dev   # then fill in the values
make dev-up                # frontend http://localhost:3000, API http://localhost:8000/api/v1/health/
make dev-migrate
make dev-test
```

`make help` lists every command for dev, staging and prod.

## Where to read next

`AGENTS.md` describes the current app and the rules for changing it.
`docs/ARCHITECTURE.md` explains how it is built, and `docs/decisions/` records
why.
