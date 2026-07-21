# Current Infrastructure Inventory

## Repository topology

- One Git repository, no submodules or nested repositories.
- Stable/default branch: `main`; recorded baseline: `8ad97ac859039cea195481307a92c60cd8dc12f9` (`Leg reordering`).
- Upgrade branch: `trippy-v2`. No worktree is used because the installed V2 documentation was uncommitted at discovery time and the legacy runtime already comes from a separate checkout.
- Initial uncommitted files were only the installed V2 protocol (`AGENTS.md`, `docs/archive/trippy-implementation-archive/`, kit archive/folder); they were preserved.

## Existing environment files and services

| Environment | Compose/env | Services and ports | Persistence/network | Notes |
|---|---|---|---|---|
| Development | `compose.dev.yml`, ignored `.env.dev` | `db` 5432, `backend` 8000, `frontend` 3000; explicit `tripline_dev_*` container names | Three named volumes; explicit `tripline_dev` network | Ports/container names collide with the already-running legacy checkout |
| Staging | `compose.staging.yml`, ignored `.env.staging` | DB internal; backend 127.0.0.1:8100, frontend 127.0.0.1:3100 | `trippy_staging_*` volumes/network | Gunicorn/Next production targets; host Nginx template uses placeholder domains |
| Production | `compose.prod.yml`, ignored `.env.prod` | DB internal; backend 127.0.0.1:8000, frontend 127.0.0.1:3000 | `trippy_prod_*` volumes/network | Gunicorn/Next production targets; host Nginx template uses placeholder domains |
| Isolated V2 local | `compose.local-isolation.yml`, ignored `.env.v2.local`, committed `.env.local-isolation.example` | DB 127.0.0.1:55433, backend 127.0.0.1:8200, frontend 127.0.0.1:3200, Redis internal only | Compose project `trippy_v2`; project-scoped DB/media/static volumes and network | Four services verified healthy with cloned data and Phase 5 migration |

All current services have health checks and database dependency ordering. Backend startup applies the existing migration graph and collects static files. Development source is bind-mounted; data/media/static use volumes.

## Runtime discovery

- A legacy Tripline stack from `/home/kevin-piranjani/Desktop/tripio` was already running before Phase 0.
- Its source database is `tripline_dev` as role `tripline_dev_user` on PostgreSQL 17.10, volume `docker_tripline_dev_postgres_data`, container `tripline_dev_db`, port 5432.
- Its media volume is `tripio_tripline_dev_backend_media` mounted by `tripline_dev_backend`.
- The legacy database was healthy, but its backend was already unhealthy and frontend restarting at discovery. Phase 0 did not restart, reconfigure, or write to those containers.
- Other running projects occupied 3000, 3001, 3085, 8000, 8002, 8050, 8085, 5432, and 55432. V2 ports were selected outside that set.

## Data and integrations

- PostgreSQL has only `plpgsql`; no PostGIS.
- The isolated local Django media volume provides private document and original photo/video storage. No object storage service exists.
- V2 Redis is internal-only, non-persistent, and used for weather cache entries. Open-Meteo is configured through environment URLs and cache duration.
- No worker, scheduler, email delivery service, monitoring, automated backup service, approved Google API credential, or analytics service exists.
- Django allauth social-account tables are installed, but no OAuth provider integration was found in application code.
- Host Nginx is documented only for staging/production and remains outside Compose as required.

## V2 reserved resources

- Future object storage: S3-compatible adapter, private local bucket `trippy-v2-local`, project-scoped volume `v2_object_storage_data`; instantiate only when a direct-upload/derivative lifecycle is approved.
- Future media worker: service `media_worker`; add a scheduler only when a concrete recurring task exists.

Operational commands and preservation evidence are in `ISOLATION_AND_DATA_PRESERVATION.md`.
