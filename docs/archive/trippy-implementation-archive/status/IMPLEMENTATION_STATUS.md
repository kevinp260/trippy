# Trippy V2 Implementation Status

## Current phase

`Phase 5 — Implemented, remediated, and clone-verified`

## Phase 0 checklist

- [x] Read pre-existing repository instructions.
- [x] Complete repository topology discovery.
- [x] Inventory backend/models.
- [x] Inventory APIs.
- [x] Inventory frontend.
- [x] Inventory Docker/deployment.
- [x] Resolve branch/worktree strategy.
- [x] Resolve Compose/service/port/environment values.
- [x] Preserve database/media safely.
- [x] Run isolated V2 environment.
- [x] Produce database gap analysis without migrations.
- [x] Produce repository-specific implementation plan.
- [x] Verify current application remains unchanged and runnable.

## Latest completed work

On 2026-07-21, the final V2 production-navigation cleanup removed the `/v2` production 404 gate, made the `/v2` home route the user-facing Globe, made `/v2/globe` a compatibility redirect to `/v2`, and hid the development-only component catalog outside development. Legacy routes with accepted V2 equivalents now redirect to V2 paths: trips, today, trip detail, trip edit, timeline create/detail, print, and sharing. V2 print preserves the overview itinerary output with print-specific chrome hiding. V2 sharing preserves owner-managed invite links, native share/clipboard fallback, collaborator role updates, and removal confirmation. Route loads, protected-route auth waits, and remaining shared loading cards use V2-aligned loading/progress surfaces so slow navigation shows immediate activity. `docker exec trippy_v2-frontend-1 npm run build` passed, and lightweight HTTP smoke checks confirmed `/v2`, `/v2/globe`, V2 print/sharing, and legacy print/sharing compatibility routes resolve in the running frontend.

On 2026-07-17, the dashboard was tightened to the reference 01 composition: a viewport-locked, full-width workspace; a compact left information stack; and a satellite globe spanning the full stage behind the overlays. Live pointer drag and the directional pad now orbit geography on both axes within a bounded latitude range. A dashboard camera transform clamps normalized apparent zoom while allowing MapLibre's internal Mercator zoom to compensate by latitude, preventing vertical orbit from reading as accidental globe-scale changes. Mouse wheel and double-click zoom use dashboard-owned easing so apparent zoom stays inside `2.45` through `3.85` throughout the gesture instead of overshooting and snapping back after `zoomend`. Responsive camera padding places the planet right and slightly below canvas center and slides along that same down-right axis while zooming. The view keeps a deliberately cropped far limit, a `2.55` reference opening, and a closer desktop inspection step whose increasing padding keeps the left globe edge beneath the cards. A balanced raster treatment keeps the central terrain less clouded, with clearer shallow-blue water, green land, and warm desert definition while avoiding exaggerated saturation. Tile cache and raster fade settings reduce fast-orbit blank sectors while the lighter localized atmospheric cap and radial edge veil blend the globe into the page. The selected/current trip and trip library form one contiguous overlay rail. Desktop, short-laptop, and mobile Playwright checks report exact viewport-height documents, no horizontal or vertical scrolling, and no overlay collisions.

## Phase 1 checklist

- [x] Resolve centralized V2 tokens.
- [x] Build development-only component catalog route.
- [x] Build shell, navigation, controls, travel, map/place, media, and system-state components.
- [x] Preserve all legacy routes and backend/API behavior.
- [x] Verify keyboard focus, accessible names, reduced motion, contrast, and provider fallbacks.
- [x] Capture desktop, tablet, and mobile baselines.
- [x] Verify production build and production route exclusion.

## Phase 2 checklist

- [x] Build deterministic globe dashboard prototype.
- [x] Build trip detail/timeline/place prototype.
- [x] Build memories/media prototype.
- [x] Build current-trip dashboard prototype.
- [x] Include loading, empty, error, permission, and provider-unavailable states.
- [x] Include reduced-motion behavior and accessible control names.
- [x] Preserve legacy routes, APIs, database schema, and stored data.
- [x] Capture desktop, tablet, and mobile screenshots for all four screens.
- [x] Record per-screen visual acceptance evidence.

## Phase 3 checklist

- [x] Add isolated, dynamically imported MapLibre and Google adapters.
- [x] Render a MapLibre globe with atmosphere, destination dots, labels, and arcs.
- [x] Fade unrelated trips and move the camera for trip/destination selection.
- [x] Coordinate globe-to-2D handoff without hidden map mounts.
- [x] Restrict detailed map data to the selected trip.
- [x] Add custom marker, traffic, external navigation, and back-to-globe paths.
- [x] Add WebGL/style, Google/provider, and reduced-motion fallbacks.
- [x] Verify desktop/mobile WebGL pixels, provider requests, interactions, URLs, accessibility, and overflow.
- [x] Verify production build and production exclusion of V2 routes.
- [ ] Validate live Google tiles and Advanced Markers with an approved restricted key/map ID.

## Phase 4 checklist

- [x] Map approved screens to existing services and actual backend gaps.
- [x] Add owner-scoped provider/custom places and trip-specific place metadata.
- [x] Add ordered trip destinations with explicit coordinates or a located place.
- [x] Add nullable plan/item place links without changing legacy location fields.
- [x] Add compatible `/api/v1/` globe, map-data, dashboard, destination, and place APIs.
- [x] Enforce existing reader/editor/owner permissions on every new trip resource.
- [x] Preserve provider/user data separation and avoid a global provider cache.
- [x] Verify apply, authenticated smoke requests, counts, and rollback on a disposable clone.
- [x] Apply the verified migrations to the isolated V2 database.
- [x] Pass migration drift checks, focused tests, full backend tests, lint, and health checks.

## Phase 5 checklist

- [x] Connect the globe dashboard to accessible trips and confirmed destinations.
- [x] Connect trip detail to overview, timeline, gaps, map data, and structured places.
- [x] Connect the current-trip dashboard to derived day data and timezone-correct selection.
- [x] Add private trip/place photo and video upload, filtering, streaming, and deletion.
- [x] Add Redis-backed weather with freshness, attribution, and explicit unavailable states.
- [x] Retain keyless Google, MapLibre failure, empty-data, and legacy-location fallbacks.
- [x] Enforce collaborator read and editor/owner mutation rules for media.
- [x] Verify media migration apply, authenticated smoke requests, counts, and rollback on a disposable clone.
- [x] Apply the verified migration to the isolated V2 database and verify Redis health.
- [x] Pass 59 backend tests, migration drift, scoped lint, TypeScript, production build, and desktop/mobile Playwright checks.
- [x] Preserve legacy routes and deterministic Phase 2 fixture adapters as rollback references.
- [x] Add V2-native trip and timeline create/edit routes without removing direct legacy rollback routes.
- [x] Make `/`, `/dashboard`, login, and verification completion use `/v2` as the default authenticated path.
- [x] Render the satellite globe for zero-trip and unlocated-trip states; verify canvas pixels and interaction.
- [x] Add Maps URL verification, six-decimal normalization, manual review fields, and optional Google autocomplete.
- [x] Align JWT access/refresh lifetimes and recover missing/expired access tokens under concurrent requests.
- [x] Make private trip/destination search functional and hide legacy tool links by default.
- [x] Make timeline editing the primary structured-place workflow for stays, activities, transfers, and multi-leg travel.
- [x] Attach confirmed inline places to the trip while preserving unresolved text-only legacy locations.
- [x] Derive user-confirmed globe destination suggestions from timeline-linked endpoint localities.
- [x] Clone-test and apply `trips.0003` and `timeline.0008`, preserving existing trips, places, plans, items, and legs.
- [x] Revalidate authenticated existing-trip APIs, all 66 backend tests, TypeScript, production build, and browser trip loading.
- [x] Reuse high-confidence matching custom timeline places and keep same-name/different-coordinate places distinct.
- [x] Back up, clone-test, and apply `trips.0004`, consolidating 6 duplicate associations to 3 without losing timeline references.
- [x] Audit legacy trip and timeline-detail behavior omitted by the four-screen prototype scope.
- [x] Add a neutral V2 trip library and remove dashboard-selection coupling from Trips navigation.
- [x] Restore read-first timeline detail parity for booking facts, legs, links, checklist, attachments, and generated moments.
- [x] Extend the V2 component catalog with reusable detail, fact, resource, task, and empty-state primitives.
- [x] Record the timeline-first place lifecycle and the distinct responsibilities of places, trip places, timeline endpoints, and globe destinations.
- [x] Recompose the dashboard as a globe-first workspace matching reference 01 hierarchy.
- [x] Recompose trip overview around title, destinations, compact map, dominant timeline, place search, and saved places matching reference 02.
- [x] Reuse V2 detail sections, resources, and context rails across trip and timeline create/edit routes.
- [x] Promote V2 routes for production, keep Globe as the sole globe-first home page, and redirect replaced legacy entry points into V2.
- [x] Add route-transition, auth-wait, and shared loading states that use the V2 shell/tokens.
- [x] Add V2-native print and sharing routes and redirect the legacy print/sharing URLs.

## Current blockers

Live Google Maps and Places validation still requires a restricted key/map ID. Google short URLs must be expanded before offline verification because the backend intentionally does not follow external redirects. Recap generation, object storage/direct uploads, derivatives, and a media worker remain intentionally deferred. Existing Phase 0 risks remain: the separately running legacy checkout was already unhealthy at discovery, and its media volume contains six orphan files with no attachment rows.

## Next action

Proceed to Phase 6 by creating isolated staging resources and running side-by-side permission, performance, accessibility, visual, and data-integrity parity checks. Legacy routes remain directly addressable as rollback paths, but normal V2 navigation does not link to them unless `NEXT_PUBLIC_SHOW_LEGACY_TOOLS=1`.
