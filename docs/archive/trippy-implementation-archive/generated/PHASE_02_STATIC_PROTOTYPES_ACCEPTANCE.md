# Phase 2 Static Prototype Acceptance

Phase 2 uses deterministic local fixtures only. No backend model, API, migration, database, media-volume, or legacy-route behavior changed.

## Globe Dashboard

- **Screen:** Globe dashboard
- **Route:** `/v2`
- **Reference image:** `references/images/01_globe_dashboard.png`
- **Data fixture:** `components/v2/v2-fixtures.ts` (`prototypeTrips`, `globeDestinations`)
- **Implementation commit:** Working tree on `trippy-v2`; commit pending

### Screenshots

- **Desktop:** `generated/screenshots/phase-02/dashboard-desktop.png` (1440x1024)
- **Tablet:** `generated/screenshots/phase-02/dashboard-tablet.png` (1024x768)
- **Mobile:** `generated/screenshots/phase-02/dashboard-mobile.png` (390x844)

### States Verified

- [x] Loading
- [x] Empty
- [x] Error
- [x] Permission
- [x] Provider unavailable
- [x] Reduced motion

### Accessibility Notes

Markers have accessible names, trip selection exposes pressed state, all controls are keyboard-focusable, and reduced motion removes marker transitions. Automated checks found no unnamed buttons or horizontal page overflow.

### Intentional Differences From Concept

The hero is a static local satellite image with deterministic markers and CSS arcs. A real MapLibre globe, camera movement, and provider handoff belong to the approved Phase 3 spike. Tokyo remains in the trip library but is not placed inaccurately on the Europe-focused image.

### Known Issues

Globe zoom and re-center controls are visual prototype commands. Non-Spain trip links remain on the dashboard until later routes exist.

### Approval Status

Implementation acceptance complete; user visual approval pending.

## Trip Detail, Timeline, And Places

- **Screen:** Trip detail/timeline/place screen
- **Route:** `/v2/trips/spain-escape`
- **Reference image:** `references/images/02_trip_timeline_places.png`
- **Data fixture:** `components/v2/v2-fixtures.ts` (`tripDestinations`) plus shared deterministic timeline/place fixtures
- **Implementation commit:** Working tree on `trippy-v2`; commit pending

### Screenshots

- **Desktop:** `generated/screenshots/phase-02/trip-desktop.png` (1440x1024)
- **Tablet:** `generated/screenshots/phase-02/trip-tablet.png` (1024x768)
- **Mobile:** `generated/screenshots/phase-02/trip-mobile.png` (390x844)

### States Verified

- [x] Loading
- [x] Empty
- [x] Error
- [x] Permission
- [x] Provider unavailable
- [x] Reduced motion

### Accessibility Notes

The place search has an associated accessible label, expandable timeline items expose expanded state, icon-only controls are named, and mobile destination overflow is contained within its horizontal selector.

### Intentional Differences From Concept

The compact map is a provider-neutral static component. Place results demonstrate the required search and fallback hierarchy without calling Google or persisting a selection.

### Known Issues

Edit, map, ticket, pin, and place-fallback commands do not mutate data in this static phase.

### Approval Status

Implementation acceptance complete; user visual approval pending.

## Memories And Media

- **Screen:** Memories/media
- **Route:** `/v2/trips/spain-escape/memories`
- **Reference image:** `references/images/03_memories_media.png`
- **Data fixture:** `components/v2/v2-fixtures.ts` (`savedLocations`, `mediaItems`)
- **Implementation commit:** Working tree on `trippy-v2`; commit pending

### Screenshots

- **Desktop:** `generated/screenshots/phase-02/memories-desktop.png` (1440x1024)
- **Tablet:** `generated/screenshots/phase-02/memories-tablet.png` (1024x768)
- **Mobile:** `generated/screenshots/phase-02/memories-mobile.png` (390x844)

### States Verified

- [x] Loading
- [x] Empty
- [x] Error
- [x] Permission
- [x] Provider unavailable
- [x] Reduced motion

### Accessibility Notes

Location filters and grid/list controls are native buttons with pressed state where applicable. Photo content has adjacent textual metadata; video duration and processing status are represented in text, not color alone.

### Intentional Differences From Concept

The gallery uses a generated local four-scene image sheet with deterministic crops. Upload, camera, place search, and recap processing are represented without storage or worker integration.

### Known Issues

Capture, upload, choose-place, and recap commands are non-persistent prototypes. Media previews are fixture imagery rather than user data.

### Approval Status

Implementation acceptance complete; user visual approval pending.

## Current-Trip Dashboard

- **Screen:** Current-trip dashboard
- **Route:** `/v2/today`
- **Reference image:** `references/images/04_live_trip_dashboard.png`
- **Data fixture:** `components/v2/v2-fixtures.ts` (`currentTripCards`, `currentTimeline`)
- **Implementation commit:** Working tree on `trippy-v2`; commit pending

### Screenshots

- **Desktop:** `generated/screenshots/phase-02/today-desktop.png` (1440x1024)
- **Tablet:** `generated/screenshots/phase-02/today-tablet.png` (1024x768)
- **Mobile:** `generated/screenshots/phase-02/today-mobile.png` (390x844)

### States Verified

- [x] Loading
- [x] Empty
- [x] Error
- [x] Permission
- [x] Provider unavailable
- [x] Reduced motion

### Accessibility Notes

Next-action commands remain visible at all anchors, reminder severity has text labels, and the timeline does not rely on line color alone. The weather summary is optional fixture text.

### Intentional Differences From Concept

The map and weather are static provider-neutral fixtures. The travel buffer is explicitly user-set and the screen makes no live-traffic or inferred leave-time claim.

### Known Issues

Countdown, weather, ticket, map, and note commands are not live until later integration phases.

### Approval Status

Implementation acceptance complete; user visual approval pending.

## Verification Summary

- Next.js production build: passed.
- Routes returned `200` in isolated development Compose: all four passed.
- Disposable production image: `/` and legacy `/trips` returned `200`; the catalog and all Phase 2 `/v2` routes returned `404`.
- Playwright: 12 route/viewport combinations passed with no horizontal document overflow, unnamed buttons, browser page errors, or failed state/fixture interactions.
- Legacy `/trips` and backend `/api/v1/health/`: returned `200` after verification; backend code, migrations, schema, and stored data are unchanged by this phase.
