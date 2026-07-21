# Phased Implementation Plan

Adapt phase details to the discovered repository. Do not collapse phases into one rewrite.

## Phase 0 — Discover and isolate

- Read all instructions.
- Inventory repository and current system.
- Resolve names/ports/branch strategy.
- Establish safe branch/worktree and isolated Docker environment.
- Back up and clone/sanitize database/media as applicable.
- Produce gap analysis and repository-specific plan.

No product features or migrations.

## Phase 1 — Design system

- Install reference images.
- Finalize provisional tokens.
- Build development-only design-system route.
- Implement shell, controls, cards, timeline, place, map-overlay, media, and state components.
- Capture responsive screenshots.

## Phase 2 — Static V2 prototypes

Using deterministic mock data, build:

1. Globe dashboard.
2. Trip detail/timeline/place screen.
3. Memories/media screen.
4. Current-trip dashboard.

Do not create schema merely to make mock screens render.

## Phase 3 — Map visual spike

- MapLibre globe matching the first reference.
- Destination dots and arcs.
- Selection and camera transition.
- Google 2D map handoff.
- Trip-only markers.
- Failure/reduced-motion fallbacks.

Approve this spike before broad integration.

## Phase 4 — Backend gaps

- Convert approved screen requirements into schema/API gaps.
- Add only justified migrations.
- Add compatible or versioned APIs.
- Test against cloned data.

## Phase 5 — Real data integration

Connect one vertical slice at a time:

- Trips/destinations.
- Timeline/tickets/gaps.
- Places/maps/navigation links.
- Media uploads/location assignment.
- Dashboard aggregation/weather.
- Recap processing later.

## Phase 6 — Parity and staging

- Side-by-side legacy/V2 validation.
- Performance, accessibility, and security review.
- Separate staging deployment and API keys.
- Controlled migration/cutover plan.
- Keep rollback path.

## Phase 7 — Legacy retirement

Only after functional parity, user acceptance, and production stability:

- Remove obsolete routes/components carefully.
- Remove compatibility code in separate reviewed work.
- Preserve database history and migration continuity.
