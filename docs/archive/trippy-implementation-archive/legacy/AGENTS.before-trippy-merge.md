# AGENTS.md — Base Instructions for AI Agents

## Mission

Build **Tripline**, a web-first app for storing and navigating personal trip timelines, tickets, links, maps, checklists, and time gaps between travel events.

The product must stay simple, flexible, and fast to use. Do not turn it into a complex travel agency, booking, or full expense-management system.

## Core stack

- Backend: Django + Django REST Framework
- Database: PostgreSQL
- Frontend: Next.js App Router + TypeScript
- Runtime: Docker Compose for dev, staging, and prod
- Host-level service: Nginx only, for staging and prod reverse proxy
- File storage: local mounted volume initially; S3-compatible storage later

## Product priorities

1. Timeline-first trip organization.
2. Flexible data entry: most timeline fields optional.
3. Fast access to tickets, URLs, app links, and maps.
4. Time-gap visibility between trip items.
5. Mobile-friendly responsive web UI.
6. Clean API suitable for future mobile apps.

## Implementation rules

- Keep backend and frontend separate.
- Backend must expose versioned API endpoints under `/api/v1/`.
- Do not rely on Django templates for the main user app.
- Use Django admin only for internal administration.
- Use PostgreSQL in all environments, including local dev.
- Do not run PostgreSQL, backend, frontend, Redis, workers, or object-storage services directly on the host.
- Development should run with Docker Compose only.
- Nginx is not required in local development.
- Staging and production Nginx configs must be documented and kept separate.
- Every environment must have its own Compose file and env file.
- Never hardcode secrets, domains, ports, API URLs, or database credentials.
- Prefer simple, readable code over over-engineered abstractions.

## Coding standards

### Backend

- Use Django apps with clear boundaries:
  - `accounts`
  - `trips`
  - `timeline`
  - `attachments`
  - `sharing`
- Use DRF serializers and viewsets where appropriate.
- Use service/helper functions for timeline sorting, gap calculations, and warnings.
- Keep permissions explicit.
- Validate file uploads by size and content type.
- Store datetime fields in UTC; display based on trip/item timezone.
- Provide pagination, filtering, and search where useful.

### Frontend

- Use Next.js App Router.
- Use TypeScript.
- Use route-based pages, not a single-page-app-only structure.
- Keep UI minimal, calm, and data-focused.
- Optimize for mobile web even though desktop is supported.
- Use reusable components for timeline cards, detail rows, badges, buttons, and empty states.
- Do not introduce large UI libraries unless clearly justified.

### Docker and deployment

- Create separate Compose files:
  - `compose.dev.yml`
  - `compose.staging.yml`
  - `compose.prod.yml`
- Create separate env files:
  - `.env.dev`
  - `.env.staging`
  - `.env.prod`
- Use named volumes for database and media storage.
- Use healthchecks for database, backend, and frontend where practical.
- In production, backend should run with Gunicorn.
- In production, frontend should run as a production Next.js server/container.
- Do not expose database ports publicly in staging/prod.

## UX rules

- Avoid visual clutter.
- Primary data: title, time, be-there-at, ticket/map actions.
- Secondary data: provider, reference code, notes, cost, checklist.
- Use a small color system with clear meaning.
- Do not use excessive shadows, gradients, or decorative elements.
- Empty states must guide the user toward the next useful action.
- Timeline cards should be readable at a glance.

## Definition of done

A feature is done only when:

- Backend model/API behavior works.
- Permissions are enforced.
- Frontend can use it through the API.
- Docker setup still runs locally.
- Basic tests are added or updated.
- Documentation is updated when behavior changes.

## First Codex task

Start with `tasks/phase-01-bootstrap.md` and create the repository skeleton. Do not start building advanced features until the base Dockerized dev environment works.
