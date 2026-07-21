# Phase 5 Real Data Integration Acceptance

Date: 2026-07-16. Environment: isolated `trippy_v2` Compose project only.

## Delivered vertical slices

- `/v2` reads accessible trips and confirmed destinations from `GET /trips/globe/`, adapts them into the MapLibre contract, and loads detailed map data only after handoff.
- `/v2/trips/{tripId}` reads real overview/map data, renders timeline gaps and ticket/map actions, lists structured places, and supports the manual place fallback.
- `/v2/today` selects a current, upcoming, then fallback accessible trip and reads the trip-scoped dashboard, weather, and map aggregates. The backend derives the default date in the selected trip timezone.
- `/v2/trips/{tripId}/memories` lists, filters, uploads, previews, and deletes private photo/video originals associated with the trip and optional saved place.
- Phase 2 fixture components remain as a rollback/reference; the four product routes no longer consume fixture data.

## Media and weather boundaries

- `MediaAsset` is additive and separate from ticket/document attachments. Uploads accept validated JPEG/PNG/WebP and MP4/MOV/WebM, use the isolated private media volume, and are streamed only through an authorized `private, no-store` endpoint.
- Collaborators can read media; only owners/editors can upload, edit metadata, or delete. Uploaded files cannot be replaced in place.
- Open-Meteo is backend-mediated and Redis-cached for 1800 seconds by default. Responses include source coordinates, cache state, fetch/expiry time, units, and attribution.
- Weather returns explicit unavailable states for missing coordinates or provider failure. Google maps retains its keyless fallback and external navigation links.
- Existing timeline location names are retained even when coordinates are absent. The dashboard still renders the interactive base globe, while the detailed map lists deduplicated names and opens Google Maps searches without fabricating pins.
- Live Google Places validation remains deferred until a restricted key is supplied. The credential-gated adapter and credential-free Maps URL/manual fallback are implemented. S3-compatible direct upload, derivatives, quotas, media workers, and recap generation remain deferred.

## Database safety gate

The active V2 database was dumped to `trippy_v2_phase5_verify`. Baseline counts were 63 migrations, 4 users, 2 trips, 2 plans, 6 timeline items, and 0 attachments/places/trip places/destinations.

1. Applied `attachments.0004_mediaasset` on the disposable database.
2. Confirmed 64 migrations, unchanged baseline counts, and 0 media rows.
3. Authenticated globe, legacy overview, media-list, and weather smoke requests all returned 200.
4. Reversed to attachments `0003`; confirmed 63 migrations, unchanged counts, and removal of the media table.
5. Applied the verified migration to the active isolated V2 database; confirmed 64 migrations and preserved core counts.
6. Deleted the disposable database/dump and the named temporary browser-verification account/trip.

## Automated verification

- Backend: `64 passed` after the post-migration URL verification and JWT policy coverage was added.
- Migration drift: `makemigrations --check --dry-run` reported no changes.
- Backend lint: scoped Ruff check passed.
- Frontend: `tsc --noEmit` passed.
- Production: Next.js `npm run build` passed after the final responsive map positioning fix.
- Runtime: PostgreSQL, backend, frontend, and internal Redis reported healthy; a Django cache write/read returned `ready` through Redis.
- Playwright: all eight route/viewport combinations returned 200 with loaded headings, zero document overflow, zero unnamed buttons, no signed-out state, and no page errors.
- Existing-data regression pass: the migrated Madrid trip rendered all 6 timeline items, 3 deduplicated name-only locations, working name-based external map searches, a loaded 1528x955 fallback image, 1px form borders, styled gap metadata, and zero horizontal overflow at 1850x973 and 390x844. Browser console and page-error collections were empty after authentication.

## Visual evidence

| Screen | Desktop | Mobile |
|---|---|---|
| Globe dashboard | `screenshots/phase-05/dashboard-desktop.png` | `screenshots/phase-05/dashboard-mobile.png` |
| Trip timeline/map/places | `screenshots/phase-05/trip-desktop.png` | `screenshots/phase-05/trip-mobile.png` |
| Memories/media | `screenshots/phase-05/memories-desktop.png` | `screenshots/phase-05/memories-mobile.png` |
| Current-trip dashboard | `screenshots/phase-05/today-desktop.png` | `screenshots/phase-05/today-mobile.png` |

Migrated Madrid regression evidence: `screenshots/phase-05/existing-data-dashboard-desktop.png`, `existing-data-map-desktop.png`, `existing-data-trip-desktop.png`, and `existing-data-trip-mobile.png`.

The browser pass caught and fixed an integration defect where an absolutely positioned Google fallback overlaid mobile headings. Both real map wrappers now establish their own positioning context; measured mobile map tops are below their headings.

The migrated-data pass also caught name-only legacy locations being excluded from `map-data`, an undefined form-border token, missing timeline-gap classes, and a blank globe state for trips without confirmed coordinates. The fixes preserve the legacy names, add day labels to multi-day timeline rows, and make the credential-free state explicit without guessing coordinates.

The post-migration repair pass added V2-native trip/timeline create and edit routes, Maps URL verification and six-decimal normalization, optional Google autocomplete, functional private-library search, satellite globe rendering for the zero-trip state, and concurrent rotated-refresh protection. Playwright created a trip, verified and saved a place, created a custom timeline plan, searched the private library, removed/invalidated the access cookie, and confirmed every concurrent refresh-dependent request returned `200` without leaving the V2 route. Desktop/mobile screenshots had no horizontal overflow or page errors; canvas screenshots changed after zoom interaction.

## Phase boundary

Phase 5 is complete. Do not cut over legacy routes or start recap infrastructure here. Phase 6 owns isolated staging, restricted provider credentials, and side-by-side parity evidence before route retirement is considered.

## Timeline/place parity correction

- Timeline editing is now the primary place workflow. Single-location items use one structured place; flights, trains, buses, and transfers use structured departure and arrival endpoints.
- The endpoint picker reuses saved trip places and supports credential-gated Google search, credential-free Maps URL verification, reviewed manual places, and an explicit text-only fallback.
- Confirmed inline places are owner-scoped, attached to the trip in the timeline transaction, and reused by maps and memories. Opening an existing text-only item does not create or match a place.
- Travel occurrences now point at their physical departure/arrival places. Compact titles prefer confirmed locality names, while physical place names remain available for map markers and item details.
- Timeline-linked localities are returned as derived destination candidates; users must confirm them before they appear on the globe.
- Trip overview now has a persistent globe-destination panel for current destinations, derived suggestions, saved-place promotion, manual coordinates, and removal. This is the direct place to assign primary trip locations for the dashboard globe.
- Standalone place creation remains available for unassigned future places but is collapsed as a secondary trip-page action.

### Parity-correction database and runtime gate

On 2026-07-17, the active isolated database was preserved at `/tmp/trippy-v2-pre-structured-places-20260717.dump` as a mode-`600` PostgreSQL custom-format archive. SHA-256: `b2def8ec059c013fe22520fc2bb2beb1a9d4c4d72490c49189d5a3e96006f88c`.

1. Restored the archive into disposable database `trippy_v2_structured_places_verify`.
2. Applied `trips.0003_place_locality_fields` and `timeline.0008_structured_endpoint_places` there; applied migration records increased from 64 to 66.
3. Preserved 4 users, 3 trips, 1 place, 1 trip-place association, 0 destinations, 2 plans, 6 timeline items, and 2 travel legs.
4. Authenticated `overview`, `map-data`, and `destination-candidates` requests returned `200` for both existing owner trips.
5. Reversed to timeline `0007` and trips `0002`; counts and the 64-migration state were restored, then the disposable database was removed.
6. Applied both migrations to the active isolated V2 database and confirmed the same counts at 66 migrations.
7. Passed migration drift and Django system checks, all 66 backend tests, `tsc --noEmit`, and an isolated production Next.js build.
8. Playwright loaded an authenticated V2 trip detail route with its timeline, no `Request Failed` text, no failed post-login API responses, and no page errors. The temporary account/trip was deleted after the check.

### Saved-place identity correction

Repeated custom or Maps-URL timeline endpoints previously created a new owner `Place` every time because only provider IDs were deduplicated. The resolver now applies these identity rules:

- Google/provider places reuse the existing owner/provider/provider-ID record.
- Located custom places reuse only when owner, whitespace/case-normalized name, latitude, and longitude match exactly.
- Unlocated custom places require the same normalized name plus an exact normalized address or locality/country pair.
- Same-name places at different coordinates remain distinct.

The active isolated database was preserved at `/tmp/trippy-v2-pre-place-dedup-20260717.dump` as a mode-`600` PostgreSQL custom-format archive. SHA-256: `a31f19c9696e6c9bfbb9287960e40d353ba949f549c03b63481bf8809d28d421`.

The archive was restored to disposable database `trippy_v2_place_dedup_verify`, where `trips.0004_merge_duplicate_custom_places` reduced 6 place rows/associations to the 3 exact physical places. Counts for structured references remained 1 plan, 4 travel-leg endpoints, and 14 timeline-item references. Existing trip overview, map-data, and places requests returned `200`. After all 68 backend tests passed, the migration was applied to active V2 and the same counts/API results were confirmed. Resolving Tirana Airport again left both place counts at 3.

`trips.0004` intentionally has a no-op reverse because recreating duplicate identities would be incorrect. Restore the verified pre-cleanup dump if the consolidation itself must be rolled back.

## Trip and timeline detail parity audit

On 2026-07-17, a second page-by-page inventory found that the four-screen prototype specification had not separately covered the neutral trip library or the legacy timeline item detail resources. The implemented correction:

- Makes `/v2/trips` a neutral searchable/status-filterable library instead of routing Trips to the dashboard-selected trip.
- Adds trip description, item/booked/completed/place totals, missing-information/tight-gap status, calendar export, and read access to every timeline item from the V2 trip page.
- Makes item detail read-first with an explicit edit mode and restores booking facts, travel legs, links, checklist, attachments, generated moments, quick actions, record metadata, and delete controls with existing permission rules.
- Adds reusable V2 detail/fact/resource/checklist/empty primitives and includes them in the development component library.
- Records timeline-first place resolution: inline confirmation reuses or saves a trip place; pre-saving is optional; text-only values remain unresolved; globe destinations require explicit confirmation.

Final validation passed TypeScript and a clean production build. Authenticated Playwright verified library navigation, item read/edit mode, calendar download, checklist toggle/reset, link create/delete, attachment/resource rendering, all expected detail sections, and zero horizontal overflow at 390x844. No post-login API failures or page errors were collected. Evidence is under `screenshots/parity-audit/`; the disposable account and owned data were removed. Full findings and remaining print/sharing/filter/reorder decisions are in `TRIPPY_TRIP_TIMELINE_PARITY_AUDIT.md`.

## Reference-layout and editor-surface remediation

On 2026-07-17, references 01 and 02 were rechecked against the integrated product routes rather than the earlier static prototype routes.

- The dashboard globe is now the full primary workspace. Heading, new-trip action, summary totals, compact trip library, and current selection are restrained overlays on the map instead of separate stacked page bands.
- Initial dashboard selection prefers a located current trip, then a located upcoming trip, before other fallbacks. The Trips navigation remains a neutral library and is not coupled to this selection.
- Trip overview now places trip identity, actions, totals, and ordered destinations beside one compact trip map. The timeline is the dominant left column; place search and the deduplicated saved-place list occupy the right column.
- Compact Google-map mode preserves live map interaction and markers when credentials are present, while omitting the duplicated internal place rail. The credential-free fallback uses the same compact footprint.
- Trip and timeline create/edit routes embed the existing validated forms inside shared `V2DetailSection` surfaces and use `V2ResourceList`/`V2ResourceRow` context rails. Reorderable travel legs remain the only nested record cards.

Authenticated Playwright covered dashboard, trip overview, trip edit, and timeline item edit at desktop plus dashboard/trip at 390px mobile. All checked documents had zero horizontal overflow; the dashboard rendered one WebGL canvas; both editor routes had zero legacy form-card wrappers; console errors, page errors, and failed post-login responses were empty. TypeScript and a clean production build passed. Evidence is under `screenshots/reference-layout/`.

### Dashboard globe framing follow-up

The dashboard now opts into an explicit full-bleed shell whose content height equals the viewport below the desktop or mobile navigation bar. It no longer relies on negative margins or an oversized minimum height. The heading, three summary cards, selected trip, and compact trip library form the left reference column; the MapLibre provider begins on the right at a constrained offset.

Dashboard MapLibre interaction is intentionally zoom-only. Center, pitch, and bearing remain fixed; pan, rotation, wheel, double-click, touch camera movement, and keyboard movement are disabled. Zoom buttons clamp to `1.15` and `2.55`; the close limit matches the partial reference crop and the far limit contains the complete globe.

Authenticated Playwright evidence:

- `1440x1000`: document and body height `1000`, stage `1216x928`, right map viewport `960.64x928` beginning at `x=479.36`, and zero overlay intersections.
- `1366x768`: document height `768`, stage height `696`, and zero overlay intersections.
- `390x844`: document height `844`, dashboard stage `390x780` directly below the `64px` mobile bar, and zero overlay intersections.
- Maximum reported `2.55` with zoom-in disabled; minimum reported `1.15` with zoom-out disabled. The reset/rotation control is absent.
- Console errors, page errors, and failed responses were empty.

Visual evidence: `screenshots/reference-layout/dashboard-globe-max.png`, `dashboard-globe-laptop.png`, and `dashboard-globe-mobile.png`.

### Reference typography and itinerary icon follow-up

The integrated dashboard and trip timeline now apply the visual language visible in references 01 and 02 rather than retaining the earlier generic teal prototype treatment.

- The V2 shell uses the Trippy monogram asset, navy interface text, sky-blue actions, and the pale cool-gray page surface.
- Dashboard and trip/timeline display headings use the shared Georgia/Times display stack; controls and metadata remain Inter/system sans.
- Dashboard totals use the reusable blue flight, teal destination, and orange timeline metric cards. The selected trip and trip library now include real or deterministic image previews.
- Timeline items use reusable semantic icons: blue flight, teal transfer, violet stay, coral food, pink event/activity, orange rail, and green bus. Gap states retain separate info/warning semantics.
- Saved trip places use the same category presentation map for city, airport, station, hotel, venue, restaurant, activity, and fallback locations.
- The trip header removes the redundant four-stat strip; count context remains with the timeline and saved-place sections.

Authenticated Playwright rendered the final dashboard and trip timeline at `1440x1000` and `390x844`. The mobile dashboard document remained exactly `844px` high; summary metrics ended at `296px`, the trip library occupied `470–626px`, and the selected trip occupied `645–830px`, confirming no overlap or page scroll. The test itinerary rendered six distinct travel icons and four categorized saved-place icons. TypeScript passed, the production build emitted fresh V2 route manifests, and the disposable account plus all owned data were removed. Updated evidence: `screenshots/reference-layout/dashboard-desktop.png`, `dashboard-mobile.png`, `trip-desktop.png`, and `trip-mobile.png`.

### Interactive glass-globe follow-up

Reference 01 review identified three remaining dashboard differences: overlay opacity was inconsistent, the satellite treatment was muted, and dashboard mode had disabled nearly all MapLibre interaction. The correction centralizes two glass surface roles and one blur/shadow treatment, raises raster saturation/contrast and page-atmosphere brightness, and replaces the generic icon buttons with a circular directional pad plus vertical zoom control.

Dashboard MapLibre now supports drag spin, rotation/tilt gestures, touch, wheel, double-click, keyboard movement, destination focus, bounded zoom, and reset to the composed Europe camera. Control readiness follows the first MapLibre style event so satellite tile latency does not unnecessarily block interaction.

Playwright verified seven named controls, zero console errors, and real camera mutations: spin changed center from `5.0000,43.0000` to `-8.4190,43.7917`, tilt changed pitch from `0` to `10`, zoom-out changed `2.55` to `2.20`, reset restored `2.55/0`, and pointer drag changed center to `21.2084,43.0000`. Computed glass styles were `rgba(248, 252, 255, 0.7)` for metrics and `rgba(252, 254, 255, 0.8)` for selection/library, all with `blur(16px) saturate(1.16)`. Live-provider desktop/mobile captures retained one canvas, zero document overflow, and no overlay intersections; on mobile the controls occupied `310–386px`, between metrics ending at `296px` and the trip library beginning at `470px`.

### Offset live-orbit follow-up

The dashboard globe now uses the whole stage as a background but applies responsive MapLibre camera padding so the planet itself sits right of and slightly below canvas center. The opening camera remains `2.55`; the far and near limits are `2.45` and `3.85`, respectively, and both preserve a composed crop instead of switching to a centered full-sphere view. Padding increases progressively above the opening zoom along the same down-right axis, moving the extra scale through the right and bottom edges while the left globe edge remains under the card rail. Moderate raster contrast, a limited shadow lift, and restrained final saturation preserve terrain and water detail without deepening the sea excessively. A feathered upper cap masks the raster polar cutoff, and a radial perimeter veil plus increased MapLibre atmosphere blend creates a continuous page-to-globe edge without a dense central haze.

Focused Playwright validation measured the live camera while the pointer was still held before the later near-limit increase. A vertical 180px gesture changed the center from `5.0000,43.0000` to `5.0000,21.3888` while retaining zoom `2.55` and pitch `0`; horizontal orbit retains the same latitude and zoom. Both limit buttons disabled at the then-current `2.45` and `3.45` bounds. At `1440x900`, the provider and stage both measure `1216x828`; at `390x844`, document dimensions remain equal to the viewport. The focused camera run reported no JavaScript page errors.

Follow-up validation replaced delayed native dashboard wheel correction with apparent-zoom clamping during the gesture. Rapid wheel-in and wheel-out samples at the reference latitude and after a near-equator vertical orbit never left the apparent range. At the shifted latitude, apparent zoom stayed bounded while raw Mercator zoom moved with latitude, confirming latitude compensation remains internal. The focused wheel run reported no console errors and no page errors.

The dashboard near inspection limit was then increased from apparent `3.25` to `3.45`. Playwright confirmed button zoom steps `2.55 -> 2.90 -> 3.25 -> 3.45`, disables zoom-in at the limit, keeps wheel zoom at `3.45`, and reports raw Mercator zoom `3.8131` after a latitude drag, below the internal `4.0` ceiling. No console errors or page errors were collected.

The latest follow-up raises the near limit from apparent `3.45` to `3.85`, with an intermediate `3.65` step recorded in the decision log. The current `3.85` cap is about a 32% apparent diameter increase over `3.45`, or about 15% larger than `3.65`; the internal raw MapLibre ceiling is now `4.45` so latitude compensation can still work without premature clamping. A browser rerun is still pending because the local Chrome sandbox failed with `SIGTRAP` and the environment refused the required unsandboxed Playwright approval after the quota was exhausted.

The dashboard satellite palette was then adjusted to reduce the cloudy center-face effect without returning to an overly vivid globe. Dashboard mode now uses modestly higher raster saturation and contrast, less hue rotation, a smaller brightness lift, and a lighter MapLibre atmosphere blend. The CSS top cap and radial edge veil were also reduced so the smoothing remains concentrated at the globe limb and page transition. Browser screenshot validation remains pending for the same local Playwright approval blocker.

Destination focus in dashboard mode now applies a responsive south/east camera-center offset instead of pinning the selected destination to the default Europe latitude. This keeps the base globe layout unchanged while making clicked destinations appear slightly higher and left in the composed dashboard view.

The trip planning surfaces now use the layered destination/place/timeline model explicitly. The trip overview presents a guide-health strip, day-grouped timeline actions, actionable gap rows, broad route destinations, and an exact place library with timeline usage context. Timeline item detail is read-first but now separates quick access, timing/place facts, booking/payment facts, route legs, generated moments, documents, checklist, and metadata. Endpoint controls keep the same saved/search/URL/manual behavior but use travel-task labels instead of implementation labels.
