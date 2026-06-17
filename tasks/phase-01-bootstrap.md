# Phase 01 — Bootstrap

## Goal

Create the initial repository with Dockerized backend, frontend, and database.

## Deliverables

- Django project under `services/backend/`.
- Next.js project under `services/frontend/`.
- Dockerfiles for backend/frontend.
- Compose files for dev/staging/prod.
- Env files for dev/staging/prod.
- Health endpoints.
- README run commands.

## Backend skeleton

- Create Django project `config`.
- Add `apps/common`.
- Add `/api/v1/health/` endpoint returning `{ "status": "ok" }`.
- Configure PostgreSQL from env.
- Configure static/media paths.

## Frontend skeleton

- Create Next.js App Router project.
- Add landing page.
- Add health/status component if useful.
- Add env-based API URL.

## Acceptance criteria

```bash
docker compose --env-file ./.env.dev -f ./compose.dev.yml up --build
```

Works and exposes:

- `http://localhost:3000`
- `http://localhost:8000/api/v1/health/`
