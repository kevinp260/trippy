# AGENTS.md

## Mission

Build **Trippy**, a web-first app for storing and navigating personal trip timelines, tickets, links, maps, checklists, media, and time gaps between travel events.

The Trippy upgrade has been merged into the primary product routes. Do not create new versioned product route trees.

## Core stack

- Backend: Django + Django REST Framework.
- Database: PostgreSQL.
- Frontend: Next.js App Router + TypeScript.
- Runtime: Docker Compose for dev, staging, and prod.
- Host-level service: Nginx only, for staging and prod reverse proxy.
- File storage: local mounted volume initially; S3-compatible storage later.

## Product priorities

1. Timeline-first trip organization.
2. Flexible data entry: most timeline fields optional.
3. Fast access to tickets, URLs, app links, and maps.
4. Time-gap visibility between trip items.
5. Mobile-friendly responsive web UI.
6. Clean API suitable for future mobile apps.

## Implementation rules

- Keep backend and frontend separate.
- Backend API endpoints stay under `/api/v1/` unless a new version is explicitly required.
- Do not rely on Django templates for the main user app.
- Use Django admin only for internal administration.
- Use PostgreSQL in all environments.
- Do not run PostgreSQL, backend, frontend, Redis, workers, or object-storage services directly on the host.
- Development should run with Docker Compose.
- Never hardcode secrets, domains, ports, API URLs, or database credentials.
- Prefer simple, readable code over over-engineered abstractions.

## Frontend rules

- Use the primary product routes documented in `docs/06-frontend-nextjs.md`.
- `/globe` is the authenticated home.
- `/dashboard` redirects to `/globe`; it is not a product destination.
- Use the Trippy UI direction in `docs/09-ui-brandbook.md`.
- Keep UI calm, compact, spatial, and data-focused.
- Use reusable components for shells, timeline cards, detail sections, facts, resources, badges, buttons, empty states, and loading/error surfaces.
- Do not reintroduce legacy page shells for upgraded product routes.

## Data safety

- Do not delete, reset, or rewrite user data unless explicitly requested.
- Do not run destructive database commands without explicit approval and a backup plan.
- Prefer additive migrations and preserve existing fields unless a data migration is explicitly planned and tested.

## Definition of done

A feature is done only when:

- Backend model/API behavior works where applicable.
- Permissions are enforced where applicable.
- Frontend uses the API through the existing auth/proxy layer.
- Docker setup still runs locally.
- Basic tests/build checks are run or a blocker is documented.
- Documentation is updated when behavior or routes change.
