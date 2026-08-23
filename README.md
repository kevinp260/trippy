# Tripline

Tripline is a web-first app for storing and navigating personal trip timelines, tickets, links, maps, checklists, and the gaps between travel events.

This repository now includes the phase 01 bootstrap skeleton:

- Django + Django REST Framework backend in `services/backend/`
- Next.js App Router frontend in `services/frontend/`
- PostgreSQL-backed Docker Compose environments at the repository root
- Local environment files at the repository root

## Project structure

```txt
tripio/
  services/
    backend/
    frontend/
  compose.dev.yml
  compose.staging.yml
  compose.prod.yml
  .env.dev
  .env.staging
  .env.prod
  config/
    nginx/
  docs/
  tasks/
```

## Run locally

Development runs entirely through Docker Compose:

```bash
docker compose --env-file ./.env.dev -f ./compose.dev.yml up --build
```

Or use the root `Makefile` shortcuts:

```bash
make dev-up
make dev-logs
make dev-migrate
make dev-test
```

Environment-specific commands are available for all three environments:

- Development: `make dev-up`, `make dev-down`, `make dev-test`
- Staging: `make staging-up`, `make staging-logs`, `make staging-migrate`
- Production: `make prod-up`, `make prod-logs`, `make prod-migrate`
- Full list: `make help`

`--env-file` matters here because Docker Compose only auto-loads a file literally named `.env`. It does not automatically load `.env.dev`, `.env.staging`, or `.env.prod` for `${...}` substitution inside the compose files.

Once the stack is up, these endpoints should be available:

- Frontend: `http://localhost:3000`
- Backend health: `http://localhost:8000/api/v1/health/`
- PostgreSQL: `localhost:5432`

## Environment files

Start from the committed, secret-free template:

```bash
cp .env.example .env.dev
```

Local env files live in:

- `.env.dev`
- `.env.staging`
- `.env.prod`

These files are ignored by Git and should stay local to your machine or deployment target.
Use the same template for staging and production, then replace every placeholder and
select the matching `DJANGO_SETTINGS_MODULE`, URLs, ports, and Docker network values.

The `env_file:` entries inside the compose files pass variables into the containers. They do not replace `docker compose --env-file ...` when the compose YAML itself contains `${...}` values such as port bindings.

## Backend notes

- Settings are split across `config/settings/base.py`, `dev.py`, `staging.py`, and `prod.py`.
- The first API endpoint is `GET /api/v1/health/`, returning `{ "status": "ok" }`.
- Static and local media roots are env-driven and mounted through Docker volumes.
- Media storage defaults to `/app/media`; set `USE_S3_STORAGE=true` and configure
  the `AWS_*` variables from `.env.example` to use a private S3-compatible bucket.
- Trip photos and cover images are resized and compressed before storage using
  the configurable WebP settings in `.env.example`.
- Auth endpoints are available under `/api/v1/auth/`.
- Trip CRUD, nested timeline creation/listing, timeline item detail updates, checklist items, links, attachments, and trip summaries are available under `/api/v1/`.

## Frontend notes

- The frontend uses Next.js App Router with TypeScript.
- The landing page reads `NEXT_PUBLIC_API_BASE_URL` and checks backend health in the browser.
- A local frontend health route is available at `GET /api/health`.
- Browser auth is handled through Next.js route handlers and HttpOnly cookies, with authenticated app requests proxied through same-origin `/api/...` routes.
- Next.js server routes use `INTERNAL_API_BASE_URL` to reach the backend container from inside Docker.
- Frontend image builds use the lockfile-driven `npm ci` path, and the frontend Docker build context ignores local build output like `.next/` and `.next-dev/` to keep staging/prod rebuilds leaner.

## Staging and production

Compose files are kept separate as required:

- `compose.staging.yml`
- `compose.prod.yml`

They are designed to run behind host-level Nginx using the configs in `config/nginx/`.
