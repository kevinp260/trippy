# Isolation and Data Preservation

## Selected isolation

- Code: branch `trippy-v2` from immutable baseline commit `8ad97ac859039cea195481307a92c60cd8dc12f9`.
- Containers: Compose project `trippy_v2` via `compose.local-isolation.yml`.
- Database: `trippy_v2_dev`, role `trippy_v2_dev_user`, volume `trippy_v2_v2_postgres_data`, host port 55433.
- Media/static: `trippy_v2_v2_backend_media` and `trippy_v2_v2_backend_static`.
- Application ports: frontend 3200 and backend 8200, loopback-bound.
- Secrets: `.env.v2.local` is ignored; `.env.local-isolation.example` contains placeholders only.

## Preservation evidence

Durable backup directory (outside Git): `/home/kevin-piranjani/.local/share/trippy/backups/20260716-8ad97ac/`. The directory is mode `700` and both artifacts are mode `600`. `/tmp/trippy-v2-preservation-20260716/` was used only as the initial restore-verification staging area.

| Artifact | SHA-256 | Verification |
|---|---|---|
| `tripline-dev-8ad97ac.dump` | `72117481dd85485d3b42c36c285dacc0306dc0bdd3fa4156946f31236b2f8620` | Native custom-format `pg_dump`; restored with `pg_restore --exit-on-error` |
| `tripline-dev-media-8ad97ac.tar.gz` | `d372b5d93ff254598f71b677121e61175cadfb00e9e1405c87807afe3ea8e727` | `tar -tzf` readable; restored to isolated media volume |

Source and restored databases both report PostgreSQL 17.10, only `plpgsql`, 61 migrations, 4 users, 2 trips, 2 plans, 6 timeline items, 2 travel legs, 0 links, 0 checklist items, 0 attachment rows, 1 membership, and 1 share link.

The media archive contains six files, while the database contains zero attachment rows. This is a pre-existing orphan-media condition. The files were preserved exactly but must not be treated as associated records or exposed by V2.

The source is a local development database, not an identified production export, but it contains accounts, trip metadata, share tokens, and private media paths. The clone remains machine-local. Before sharing fixtures, staging use, or multi-user development, replace user identity fields, passwords, tokens, provider/reference codes, ticket URLs, and precise location data, then remove orphan files.

## Commands

Start/stop/status:

```bash
docker compose --env-file ./.env.v2.local -f ./compose.local-isolation.yml up -d
docker compose --env-file ./.env.v2.local -f ./compose.local-isolation.yml ps
docker compose --env-file ./.env.v2.local -f ./compose.local-isolation.yml logs -f
docker compose --env-file ./.env.v2.local -f ./compose.local-isolation.yml down
```

Create new source backups outside the repository:

```bash
BACKUP_DIR="$HOME/.local/share/trippy/backups/$(date +%Y%m%d-%H%M%S)"
install -d -m 700 "$BACKUP_DIR"
docker exec tripline_dev_db sh -lc 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc --no-owner --no-privileges' > "$BACKUP_DIR/tripline-dev.dump"
docker exec tripline_dev_backend tar -C /app/media -czf - . > "$BACKUP_DIR/tripline-dev-media.tar.gz"
chmod 600 "$BACKUP_DIR"/*
sha256sum "$BACKUP_DIR"/*
tar -tzf "$BACKUP_DIR/tripline-dev-media.tar.gz" >/dev/null
```

Restore into an empty isolated V2 database only:

```bash
docker compose --env-file ./.env.v2.local -f ./compose.local-isolation.yml up -d db
docker compose --env-file ./.env.v2.local -f ./compose.local-isolation.yml exec -T db sh -lc 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --no-privileges --exit-on-error' < "$BACKUP_DIR/tripline-dev.dump"
docker compose --env-file ./.env.v2.local -f ./compose.local-isolation.yml up -d backend
docker compose --env-file ./.env.v2.local -f ./compose.local-isolation.yml exec -T backend tar -C /app/media -xzf - < "$BACKUP_DIR/tripline-dev-media.tar.gz"
```

Reset is destructive only to the isolated V2 project. Confirm `docker compose ... ps` shows project `trippy_v2` before running:

```bash
docker compose --env-file ./.env.v2.local -f ./compose.local-isolation.yml down --volumes
```

After a restore, compare core row counts, `showmigrations --plan`, media file count, both health endpoints, and an authenticated trip/API smoke flow before migration testing.

## Verification completed

- Isolated DB, backend, and frontend containers are healthy.
- Frontend `GET /api/health`, backend `GET /api/v1/health/`, and frontend `/trips` returned 200.
- All 50 backend tests pass.
- Next.js production build succeeds and enumerates all current routes.
- The legacy containers and source volumes were not changed.
