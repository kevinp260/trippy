# Docker and environments

## Requirement

All application runtime services run as Docker containers:

- `db`: PostgreSQL
- `backend`: Django API under Gunicorn, 3 processes of 8 threads
  (`GUNICORN_WORKERS`, `GUNICORN_THREADS`)
- `frontend`: Next.js
- `media_worker`: `process_media_queue`, which makes the smaller copies of photos
- `reminder_worker`: `send_due_reminders`, which turns due item reminders into notifications
- `notify_worker`: kvn-notify's delivery worker, which sends Web Push
- `account_worker`: `process_account_jobs`, which handles exports and scheduled deletions
- `db_backup`: nightly dumps (staging and prod)
- `mailpit`: catches outgoing mail (dev only)

There is no Redis service. When `REDIS_URL` is empty, Django's cache is
per-process memory.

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
  - `staging.trippy.example.com`
  - `api.staging.trippy.example.com`

### Production

- Runs on a server.
- Uses host Nginx reverse proxy.
- Backend/frontend/database run in Docker.
- Database port is not public.
- Uses production domain, for example:
  - `trippy.example.com`
  - `api.trippy.example.com`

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

Production builds use persistent BuildKit caches for npm downloads, Next.js
compilation output, and Python packages. These caches are reused by subsequent
builds on the same Docker host. The frontend production image uses Next.js
standalone output, and the backend and media worker share the same built image.
`TRIPPY_BACKEND_IMAGE` can override the shared backend image tag when a registry
or versioned deployment tag is required.

Routine deployments can build only the application images before starting the
stack, avoiding unnecessary work for PostgreSQL:

```bash
docker compose --env-file ./.env.prod -f ./compose.prod.yml build backend frontend
docker compose --env-file ./.env.prod -f ./compose.prod.yml up -d
```

The first build on a new Docker host still downloads dependencies and performs a
complete Next.js compilation. Do not prune the Docker builder cache between
deployments if warm rebuild performance is desired.

Use `--env-file` with these commands. Docker Compose only auto-loads a file named `.env`, so `.env.dev`, `.env.staging`, and `.env.prod` must be passed explicitly unless you export the variables in your shell first.

The `env_file:` setting inside each service is still useful because it passes the same variables into the running containers. It does not handle compose-time `${...}` interpolation on its own.

Use the committed `.env.example` as the complete starting point for each local
environment file. It contains safe placeholders only and must not be populated
with real deployment secrets in Git.

## Email in development

`compose.dev.yml` runs **mailpit**, a local mail catcher. Django posts to it
over SMTP (`EMAIL_HOST=mailpit`, `EMAIL_PORT=1025`) and its web inbox is on
`MAILPIT_HTTP_HOST_PORT`, so verification and password-reset mail can be opened
and read exactly as it will arrive. Nothing leaves the machine.

Staging and production use the same variables against a real provider:
`EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`,
`EMAIL_USE_TLS`, `EMAIL_USE_SSL`, `EMAIL_TIMEOUT`, `DEFAULT_FROM_EMAIL` and
`SERVER_EMAIL`. For Gmail that is `smtp.gmail.com` on port 587 with TLS, and an
**App Password** — Google rejects the account password for SMTP.

## Google Sign-In credentials

One Google Cloud OAuth 2.0 **Web application** client covers both sides.
`GOOGLE_OAUTH_CLIENT_ID` is read by the backend to verify the token's audience,
and `NEXT_PUBLIC_GOOGLE_CLIENT_ID` is the same value baked into the frontend
bundle at build time. Add the app origin to the client's authorised JavaScript
origins. Leaving them blank simply hides the Google button; email sign-in is
unaffected.

## Service naming

Use the simple service names listed under Requirement. Workers run management
commands from the backend image rather than having images of their own.

## Volumes

Use named volumes:

```txt
postgres_data
backend_media
backend_static
```

The backend media volume remains mounted in every environment so local mode is
always available. `USE_S3_STORAGE=false` stores files at `MEDIA_ROOT` (normally
`/app/media`). `USE_S3_STORAGE=true` makes the private S3-compatible bucket the
default Django file storage; the mounted media volume is then retained but unused.

S3 variables are passed through the existing backend `env_file` configuration,
so no separate object-storage container or Compose service is required. See
`docs/operations/security-and-storage.md` for the full configuration and cutover process.

The `media_worker` runs `python manage.py process_media_queue` from the backend
image. It uses PostgreSQL-backed media states as a durable queue, shares the
backend media volume in local-storage mode, and uses the same S3 settings as the
backend in S3 mode. It depends on a healthy backend so migrations finish before
queue processing begins.

Photos from before there were smaller copies are in the same queue, after the
new ones, so they get theirs by themselves after a deploy. To see how far it is:

```sh
docker compose --env-file ./.env.prod -f ./compose.prod.yml exec media_worker python manage.py process_media_queue --status
```

A photo is tried three times. `--retry` in place of `--status` puts the ones that
were given up on back in line, for after a storage outage.

## Networks

Use one internal app network per environment:

```txt
trippy_dev
trippy_staging
trippy_prod
```

Each app network must declare explicit IPAM settings through the environment
variables below:

```txt
TRIPPY_DOCKER_SUBNET
TRIPPY_DOCKER_GATEWAY
```

Do not let Docker auto-assign these ranges. On developer laptops, Docker can
otherwise choose a bridge subnet that overlaps the local Wi-Fi or VPN network,
which installs a host route that steals traffic from the real network. The
committed local defaults use small `172.16.240.0/24`-style ranges that avoid the
common `192.168.0.0/24` home LAN and the currently used Docker bridge ranges on
the development machine. Override them per host if that host already routes
those subnets.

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
