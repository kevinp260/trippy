# Phase 3 Map And Provider Spike Acceptance

Phase 3 replaces the static globe on the development-only `/v2` dashboard with isolated map provider adapters. It does not change backend code, APIs, migrations, database schema, stored data, or legacy routes.

## Scope Implemented

### MapLibre Globe

- Lazy-loads MapLibre GL JS `5.24.0` only when the globe is mounted.
- Reads the style URL from `NEXT_PUBLIC_MAPLIBRE_STYLE_URL`; no provider URL is hardcoded in application code.
- Uses globe projection with atmosphere, restrained colour overrides, drag, tilt, zoom, and reset controls.
- Renders deterministic destination GeoJSON for all fixture trips.
- Fades destinations outside the selected trip and limits labels to selected-trip destinations.
- Builds selected-trip arcs with great-circle interpolation.
- Reorients to selected trips and zooms toward selected destinations.
- Uses immediate camera changes when reduced motion is requested.
- Exposes visible, keyboard-accessible destination controls in addition to canvas marker clicks.
- Falls back to the local satellite overview and saved destination list if WebGL, the style, or the provider fails.

### Google 2D Adapter

- Lazy-loads the official `@googlemaps/js-api-loader` `2.1.1` only after the globe-to-map handoff.
- Requires both `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` and `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID`; no key is present in the repository or local Phase 3 environment.
- Keeps MapLibre and Google renderers mutually exclusive; hidden Google maps are never mounted.
- Configures a detailed top-down map, custom numbered Advanced Markers, trip-only places, and an optional user-controlled Traffic Layer.
- Keeps external Google Maps navigation links visible in both live and fallback paths.
- Does not load Routes, Places, Street View, or Immersive Maps APIs.
- Falls back to a provider-neutral map, place names, addresses, coordinates, and external links when credentials or the provider are unavailable.

## Interaction Verification

- [x] Select a trip and update active/faded destination data.
- [x] Select a destination and update camera/selection state.
- [x] Transition from globe to the detailed trip map with coordinated fade.
- [x] Unmount the globe before mounting the detailed adapter.
- [x] Show only four Spain Escape places in the detailed/fallback view.
- [x] Generate four valid external Maps URLs with `api=1` and coordinate queries.
- [x] Return from detailed map to a newly initialized globe.
- [x] Force the MapLibre outage fallback.
- [x] Exercise the missing-Google-credentials fallback.
- [x] Apply reduced-motion CSS and immediate camera branches.
- [ ] Render live Google tiles and Advanced Markers with an approved restricted key/map ID.

## Screenshots

- **MapLibre globe, desktop:** `generated/screenshots/phase-03/globe-desktop.png`
- **MapLibre globe, mobile:** `generated/screenshots/phase-03/globe-mobile.png`
- **Google fallback handoff, desktop:** `generated/screenshots/phase-03/trip-map-fallback-desktop.png`
- **Google fallback handoff, mobile:** `generated/screenshots/phase-03/trip-map-fallback-mobile.png`
- **MapLibre failure fallback, desktop:** `generated/screenshots/phase-03/globe-fallback-desktop.png`
- **MapLibre failure fallback, mobile:** `generated/screenshots/phase-03/globe-fallback-mobile.png`

The screenshots are map-stage captures at the responsive dashboard dimensions. They intentionally isolate provider composition from surrounding Phase 2 content.

## Automated Evidence

- Next.js container production build: passed.
- Disposable production image without map environment values: passed.
- Production route guard: `/` and legacy `/trips` returned `200`; `/v2`, `/v2/today`, and `/v2/trips/spain-escape` returned `404`.
- Live MapLibre requests: 63 successful/observed demo-style responses on desktop and 44 on mobile in the final run.
- Canvas pixel samples: 292 distinct colours at 1158x588 desktop; 428 distinct colours in the visible 360x386 mobile sample.
- Horizontal overflow: none at desktop or mobile.
- Unnamed buttons: none.
- Browser page errors after excluding the expected unauthenticated `/api/auth/me` response: none.
- Production dependency audit: the pre-existing Next.js/PostCSS chain reports two moderate advisories; the new map packages add no reported production advisory. The suggested forced fix is a breaking Next.js downgrade and was not applied.

## Performance And Accessibility Notes

- MapLibre and Google code are dynamically imported at their point of use.
- Only one renderer exists at a time.
- The map stage has stable dimensions at desktop and mobile sizes.
- Destination selection has a DOM alternative to canvas-only interaction.
- Map commands and external links have accessible names.
- Provider status and failure modes use text, not colour alone.
- Reduced motion disables provider fade animation and camera easing.

## Known Limits And Gate

- The MapLibre demo style is suitable only for the development spike. A production style/tile provider, terms, attribution, availability, and budget must be approved separately.
- A live Google render is not validated because no restricted API key/map ID was supplied. The keyless fallback is the expected local behavior.
- Deterministic map fixtures are not connected to current APIs or persisted models.
- Provider telemetry and production quotas are not added in this phase.

## Approval Status

Implementation acceptance is complete. Live Google validation with approved credentials remains pending. The user explicitly authorized Phase 4 on 2026-07-16, so the provider-neutral Phase 3 gate is closed while live-provider validation remains a tracked follow-up.
