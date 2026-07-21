# Repository Discovery Checklist

Complete this checklist before deciding names, ports, branches, services, or migrations.

## Repository topology

- Locate Git root(s), submodules, nested repositories, and workspaces.
- Identify the stable/default branch and current branch.
- Identify uncommitted changes and do not discard them.
- Locate all existing `AGENTS.md`, project instructions, READMEs, architecture documents, and deployment notes.

## Backend

- Confirm framework and version.
- Locate settings modules and environment selection.
- Inventory installed applications/modules.
- Inventory models, migrations, serializers/schemas, views/controllers, permissions, signals, tasks, and admin configuration.
- Identify authentication and authorization flows.
- Identify file/media storage implementation.
- Identify timezone strategy.
- Identify APIs used by current web/mobile clients.

## Frontend

- Confirm framework, version, rendering mode, route structure, state/data libraries, form handling, styling system, component library, and test tooling.
- Identify existing design tokens and reusable components.
- Identify legacy screens that already satisfy V2 requirements.
- Determine whether V2 belongs in the current frontend or a side-by-side frontend.

## Containers and infrastructure

- Inventory Compose files, Dockerfiles, images, service names, networks, volumes, health checks, and dependency order.
- Inventory dev, staging, and production environment patterns.
- Identify occupied local ports from configuration and running containers.
- Identify host Nginx configuration patterns.
- Identify database, Redis, workers, schedulers, S3/MinIO, email, monitoring, and backup services.

## Database and data

- Record database engine/version, extensions, schemas, database names, roles, and persistent volumes.
- Identify existing trip, timeline, ticket, location, attachment, media, participant, reminder, and sharing data.
- Determine whether PostGIS is already installed. Do not add it unless spatial queries justify it.
- Identify current backup/restore procedures.

## External integrations

- Inventory Google APIs, map providers, weather providers, OAuth, S3, email, ticket parsing, and analytics.
- Identify existing Google Maps URL generation and preserve it where valid.
- Locate API key handling and restrictions.

## Required discovery outputs

Create repository-specific documents from the templates:

- `docs/archive/trippy-implementation-archive/generated/CURRENT_BACKEND_INVENTORY.md`
- `docs/archive/trippy-implementation-archive/generated/CURRENT_API_INVENTORY.md`
- `docs/archive/trippy-implementation-archive/generated/CURRENT_FRONTEND_INVENTORY.md`
- `docs/archive/trippy-implementation-archive/generated/CURRENT_INFRASTRUCTURE_INVENTORY.md`
- `docs/archive/trippy-implementation-archive/generated/DATABASE_GAP_ANALYSIS.md`
- `docs/archive/trippy-implementation-archive/generated/TRIPPY_IMPLEMENTATION_PLAN.md`
