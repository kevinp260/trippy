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

## Legal, privacy, and account lifecycle

- Public Privacy Policy and Terms of Service pages must remain accessible without authentication.
- Legal pages must describe actual application behavior and configured providers; never invent controller identity, retention periods, hosting regions, subprocessors, or transfer mechanisms.
- Treat privacy-copy changes as product changes: when data collection, sharing, storage, map/provider integrations, authentication, notifications, analytics, advertising, billing, or retention behavior changes, review the Privacy Policy and Terms.
- Google Maps/Places integrations must keep the required Google terms/privacy references and attribution behavior.
- Do not describe the Privacy Policy as blanket user consent. Consent must be requested separately when a feature legally depends on consent.
- Account deletion must never be implemented as a bare `User.delete()` call.
- Before deleting an account, calculate impact on owned private trips, owned shared trips, memberships, places, timeline data, attachments, media, reminders, push subscriptions, auth/social records, caches, and physical stored files.
- Shared-trip ownership transfer must preserve referential integrity, including user-owned `Place` records and media ownership.
- A trip that more than one person can edit is a shared workspace, not one person's property. When an owner deletes their account it passes to one of the existing editors and keeps its content, including media contributed by the departing user. Readers do not count towards this; a trip shared only with readers is deleted like a private one.
- That rule only holds because the Terms state it as a condition of collaborating. If the Terms stop saying so, the behaviour must change with them.
- Outside a shared trip, do not transfer a user's personal media to another account. Deletion is the default.
- Do not guess historical creator/uploader attribution. Add nullable attribution fields prospectively if required.
- Database deletion is not complete while applicable personal files remain in active object/local storage.
- Document backup/log retention before claiming a deletion timeline in user-facing legal text.
- Account deletion implementation is a separate task from publishing legal pages unless the user explicitly combines the scopes.

## Definition of done

A feature is done only when:

- Backend model/API behavior works where applicable.
- Permissions are enforced where applicable.
- Frontend uses the API through the existing auth/proxy layer.
- Docker setup still runs locally.
- Basic tests/build checks are run or a blocker is documented.
- Documentation is updated when behavior or routes change.
