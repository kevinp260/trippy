# Repository-Specific V2 Implementation Plan

Phases 0–2 are complete and Phase 3 is implemented pending its live Google/visual gate. Later phases require explicit continuation.

## Phase 1 - Design system

- Introduce V2 tokens alongside current `globals.css`; retain Lucide and existing accessible field controls.
- Add development-only `/v2/design-system` in the existing Next.js app.
- Build shell/navigation, trip/timeline/gap/next-action/place/map/media/system-state primitives from current components.
- Use deterministic mock data and verify 1440x1024, 1024x768, and 390x844 with Playwright before changing legacy routes.

Gate: approved component states and screenshots; legacy routes and `/api/v1` remain unchanged.

## Phase 2 - Static V2 routes

Status: complete on 2026-07-16; see `PHASE_02_STATIC_PROTOTYPES_ACCEPTANCE.md`.

- Add `/v2`, `/v2/trips/[tripId]`, `/v2/trips/[tripId]/memories`, and `/v2/today` with mock data.
- Reuse domain types and action language, but avoid schema/API work merely to populate prototypes.
- Include loading, empty, error, permission, map-unavailable, and reduced-motion states.

Gate: responsive visual acceptance records for all four reference screens.

## Phase 3 - Map/provider spike

Status: implemented on 2026-07-16; see `PHASE_03_MAP_SPIKE_ACCEPTANCE.md`. Live Google rendering awaits approved restricted credentials.

- Add MapLibre behind a globe component/provider boundary and Google Maps behind a separate 2D adapter.
- Drive the globe with mock/general destination data and verify selection, arcs, fallback, camera transition, and reduced motion.
- Preserve current external Google Maps URL helpers; do not add Routes API or paid keys until quotas/restrictions are approved.

Gate: visual/performance/failure approval before backend integration.

## Phase 4 - Backend gaps

- Convert approved screens into API contracts; reuse `overview`, `today`, timeline, gap, warnings, coordinates, links, and permissions.
- Add structured place/destination models only where the approved contract cannot use current data.
- Add nullable relations and compatible `/api/v1` fields/new endpoints; use `/api/v2` only for unavoidable incompatibility.
- Test every migration on a newly restored clone with before/after counts and API smoke tests.

Gate: additive migrations, permission tests, migration evidence, and rollback instructions.

## Phase 5 - Vertical integration

Order: globe trip summary, trip timeline/map/places, current-trip dashboard, media upload/gallery, then recap jobs. Keep each legacy page available until its V2 route reaches parity.

Add Redis, S3-compatible local storage, and `media_worker` only when their first approved vertical slice needs them. Weather uses an Open-Meteo adapter/cache and must show freshness.

Gate: real cloned-data flows, provider fallbacks, tests, and no cross-user asset access.

## Phase 6 - Staging and parity

- Create separate staging data/media/API keys and budget controls; resolve real hostnames then update Nginx templates.
- Run side-by-side legacy/V2 permission, performance, accessibility, visual, and data-integrity checks.
- Document cutover and rollback without changing production data directly.

## Phase 7 - Legacy retirement

Retire routes/components only after user acceptance and production stability. Remove compatibility code in separate reviewed changes; never rewrite migration history.
