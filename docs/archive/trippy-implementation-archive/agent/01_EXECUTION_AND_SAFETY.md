# Execution and Safety Rules

## Core behavior

- Work incrementally and keep the repository runnable.
- Inspect before changing.
- Reuse working code and models unless a documented defect or incompatibility requires change.
- Prefer small reviewable commits or clearly separated change groups.
- Maintain backward compatibility until the V2 path reaches parity.
- Record assumptions and decisions in repository documentation.

## Data safety

- Never connect V2 development services to production data stores.
- Never run new migrations against production or the current preserved database.
- Before cloning a database, identify whether it contains personal or production-derived data.
- Sanitize production-derived data before routine local development.
- Use separate database names, users, volumes, Compose project names, Redis namespaces, media buckets/prefixes, and ports.
- Create a verified database backup before migration testing.
- Do not commit dumps, uploaded tickets, private media, tokens, credentials, or real `.env` files.

## Git safety

- Discover the repository topology before choosing a branch strategy.
- Prefer a dedicated V2 branch. Use a worktree when the local environment and repository topology support it safely.
- If repositories or submodules are separate, use a consistent documented branch strategy without reorganizing them during the redesign.
- Do not force-push, rewrite published history, delete branches, or remove tags.
- Tag or record the stable baseline before feature changes.

## Database migration safety

- Inventory existing tables/models before proposing additions.
- Prefer additive nullable fields and related models.
- Do not delete, rename, or repurpose existing fields during early phases.
- Do not change field meaning silently.
- Do not make optional fields required without a safe data migration and rollout plan.
- Test migrations on a cloned database with realistic data.
- Do not use fake migrations without a written reason and validation procedure.

## UI safety

- Do not replace every screen at once.
- Build shared tokens and components first.
- Keep a legacy route or build available until the corresponding V2 flow reaches parity.
- Do not invent a new visual direction. The reference images and brandbook are the visual source of truth.
- Do not implement map providers directly inside page components; use adapters/services.

## External services

- No real API key belongs in source control.
- Use separate keys/projects for local, staging, and production where supported.
- Apply HTTP referrer, API, origin, IP, or application restrictions as appropriate.
- Set budgets, alerts, and quotas before enabling paid traffic.
- Do not add the Google Routes API; actual navigation is delegated to Google Maps URLs.

## Destructive actions

Do not perform destructive operations unless they are essential, reversible, and documented. When a safe non-destructive alternative exists, choose it.
