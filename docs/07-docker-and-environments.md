# 07 — Docker and Environments

## Requirement

All application runtime services must run as Docker containers:

- Backend
- Frontend
- Database
- Future Redis
- Future worker
- Future object storage or supporting services

Only host-level Nginx runs directly on the server for staging and production.

## Environments

### Development

- Runs locally.
- No Nginx.
- Exposes frontend at `localhost:3000`.
- Exposes backend at `localhost:8000`.
- Exposes database at `localhost:5432` for developer tooling only.
- Uses mounted volumes for live reload.

### Staging

- Runs on a server.
- Uses host Nginx reverse proxy.
- Backend/frontend/database run in Docker.
- Database port is not public.
- Uses staging domain, for example:
  - `staging.tripline.example.com`
  - `api.staging.tripline.example.com`

### Production

- Runs on a server.
- Uses host Nginx reverse proxy.
- Backend/frontend/database run in Docker.
- Database port is not public.
- Uses production domain, for example:
  - `tripline.example.com`
  - `api.tripline.example.com`

## Compose files

Use separate files:

```txt
compose.dev.yml
compose.staging.yml
compose.prod.yml
```

## Env files

Use separate files:

```txt
.env.dev
.env.staging
.env.prod
```

In the real app repo, these files should stay local to the machine or deployment target and should not be committed with real secrets.

## Run commands

Development:

```bash
docker compose --env-file ./.env.dev -f ./compose.dev.yml up --build
```

Staging:

```bash
docker compose --env-file ./.env.staging -f ./compose.staging.yml up -d --build
```

Production:

```bash
docker compose --env-file ./.env.prod -f ./compose.prod.yml up -d --build
```

Use `--env-file` with these commands. Docker Compose only auto-loads a file named `.env`, so `.env.dev`, `.env.staging`, and `.env.prod` must be passed explicitly unless you export the variables in your shell first.

The `env_file:` setting inside each service is still useful because it passes the same variables into the running containers. It does not handle compose-time `${...}` interpolation on its own.

## Service naming

Use simple service names:

```txt
db
backend
frontend
```

Future services:

```txt
redis
worker
scheduler
object-storage
```

## Volumes

Use named volumes:

```txt
postgres_data
backend_media
backend_static
```

## Networks

Use one internal app network per environment:

```txt
tripline_dev
tripline_staging
tripline_prod
```

## Port policy

Development:

- Frontend port exposed.
- Backend port exposed.
- Database port exposed locally only.

Staging/prod:

- Frontend port bound to localhost only or internal network.
- Backend port bound to localhost only or internal network.
- Database port not exposed.
- Nginx reverse proxies to frontend/backend.

## Healthchecks

Add healthchecks for:

- PostgreSQL via `pg_isready`.
- Backend via `/api/v1/health/`.
- Frontend via `/` or `/api/health` if added.
