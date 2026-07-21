# Decision Log

Add decisions chronologically.

## Template

### YYYY-MM-DD — Decision title

- **Context:**
- **Options considered:**
- **Decision:**
- **Reason:**
- **Consequences:**
- **Reversal plan:**
- **Related files/issues:**

### 2026-07-16 — Preserve the immutable baseline and use a dedicated branch

- **Context:** The V2 kit was installed as uncommitted documentation on `main`; a separate legacy checkout already runs the old containers.
- **Options considered:** Worktree from `main`; branch in this checkout; reorganize repositories.
- **Decision:** Record `8ad97ac859039cea195481307a92c60cd8dc12f9` as the baseline and use branch `trippy-v2` in this checkout without a worktree.
- **Reason:** This preserves installed protocol files and avoids moving or altering the separate legacy runtime.
- **Consequences:** Code history is isolated; runtime isolation is handled independently by Compose.
- **Reversal plan:** Switch back to `main`; the baseline commit remains unchanged.
- **Related files/issues:** `generated/CURRENT_INFRASTRUCTURE_INVENTORY.md`

### 2026-07-16 — Use a standalone V2 Compose project

- **Context:** Current development container names and ports collide with an already-running legacy stack and other local projects.
- **Options considered:** Override the existing Compose file; stop legacy containers; create a standalone local V2 file.
- **Decision:** Add `compose.local-isolation.yml` with project `trippy_v2`, ports 3200/8200/55433, and project-scoped volumes/network.
- **Reason:** The file is explicit, reversible, and can run without changing current dev/staging/prod environments.
- **Consequences:** V2 commands must always specify `.env.v2.local` and `compose.local-isolation.yml`.
- **Reversal plan:** Bring down only the `trippy_v2` project; remove the Phase 0 scaffolding after data export if no longer needed.
- **Related files/issues:** `compose.local-isolation.yml`, `.env.local-isolation.example`

### 2026-07-16 — Treat cloned development data as sensitive

- **Context:** The source is identified as a local dev database but includes accounts, trip/share data, and a media volume.
- **Options considered:** Empty V2 database; destructive source sanitization; private exact clone.
- **Decision:** Keep verified private backups under `~/.local/share/trippy/backups/` outside Git and restore an exact machine-local clone. Require sanitization before sharing, staging, or routine multi-user development.
- **Reason:** Exact data provides migration realism without modifying the source; its provenance is not proven production-derived.
- **Consequences:** The clone and `/tmp` backups must not be published or committed.
- **Reversal plan:** Destroy only V2 volumes and restore a sanitized dump.
- **Related files/issues:** `generated/ISOLATION_AND_DATA_PRESERVATION.md`

### 2026-07-16 — Preserve media despite orphan-file mismatch

- **Context:** The source media volume contains six files while the source database contains zero attachment rows.
- **Options considered:** Delete or ignore orphan files; copy only database-linked files; preserve the source volume exactly.
- **Decision:** Archive and clone all media, mark all six files as pre-existing orphans, and do not expose them as attachments.
- **Reason:** Phase 0 preservation must not destroy unexplained files.
- **Consequences:** A later sanitation/cleanup task must decide retention after ownership review.
- **Reversal plan:** Recreate the V2 media volume from the verified archive.
- **Related files/issues:** `generated/ISOLATION_AND_DATA_PRESERVATION.md`

### 2026-07-16 — Evolve the existing frontend and API side by side

- **Context:** The repository already uses the approved Next.js App Router and versioned DRF API, with reusable timeline and form components.
- **Options considered:** Replace current routes; create a second frontend service; add temporary `/v2` routes.
- **Decision:** Use the existing frontend with temporary `/v2/...` routes and preserve `/api/v1/` contracts.
- **Reason:** This minimizes duplication and keeps a route-level rollback path.
- **Consequences:** Legacy routes remain until per-screen parity; incompatible API changes require explicit justification.
- **Reversal plan:** Remove unapproved `/v2` routes without touching legacy pages or data.
- **Related files/issues:** `generated/CURRENT_FRONTEND_INVENTORY.md`, `generated/CURRENT_API_INVENTORY.md`

### 2026-07-16 — Do not add PostGIS or idle infrastructure in Phase 0

- **Context:** Current needs use decimal coordinates; Redis, object storage, and workers do not yet serve an implemented flow.
- **Options considered:** Add all target services now; reserve names and add only when required.
- **Decision:** Keep plain latitude/longitude, reserve isolated future resource names, and defer Redis/S3-compatible storage/workers until their approved phases.
- **Reason:** Avoids migrations and operational complexity before contracts and lifecycle rules exist.
- **Consequences:** Phase 4/5 must add services incrementally with health checks and permission tests.
- **Reversal plan:** Add PostGIS or services later through documented, reviewed environment changes.
- **Related files/issues:** `generated/DATABASE_GAP_ANALYSIS.md`, `generated/CURRENT_INFRASTRUCTURE_INVENTORY.md`

### 2026-07-16 — Isolate the V2 component layer and catalog route

- **Context:** Existing global CSS and routes must remain stable while V2 visual foundations are validated.
- **Options considered:** Restyle existing pages immediately; add a global V2 stylesheet; use a scoped CSS module and development-only route.
- **Decision:** Add shared components under `components/v2/`, scope tokens/styles through `v2-ui.module.css`, and render them at `/v2/design-system` only in development.
- **Reason:** The approach prevents legacy regressions, supports page-by-page migration, and keeps the catalog out of production.
- **Consequences:** V2 product routes will compose this layer; existing components remain unchanged until parity work.
- **Reversal plan:** Remove the V2 directory and route without touching current application routes or APIs.
- **Related files/issues:** `services/frontend/components/v2/`, `services/frontend/app/v2/design-system/`

### 2026-07-16 — Resolve Phase 1 visual tokens through the coded baseline

- **Context:** Concept references suggested large radii and broad glass effects, while implementation rules require compact operational surfaces and strong responsive behavior.
- **Options considered:** Copy concept values literally; retain legacy 24px cards; use restrained 8px cards and semantic tokens.
- **Decision:** Use an 8px maximum card/control radius, no decorative gradients, a cool neutral background, teal primary actions, semantic state colors, and Lucide icons.
- **Reason:** The resulting system keeps the reference hierarchy and tone while remaining dense, accessible, and consistent with implementation constraints.
- **Consequences:** Future V2 screens must consume these tokens instead of introducing page-local values.
- **Reversal plan:** Adjust centralized module tokens and refresh approved screenshots rather than patching individual pages.
- **Related files/issues:** `design/DESIGN_TOKENS.md`, `generated/PHASE_01_DESIGN_SYSTEM_ACCEPTANCE.md`

### 2026-07-16 — Keep Phase 2 prototypes deterministic and provider-neutral

- **Context:** The four V2 screens need visual and interaction validation before provider or database contracts are approved.
- **Options considered:** Connect current APIs opportunistically; introduce temporary schema; use route-local deterministic fixtures and local visual assets.
- **Decision:** Build development-only `/v2` routes from shared deterministic fixtures, a generated local globe image, a generated local media sheet, and provider-neutral map components.
- **Reason:** This validates hierarchy, responsive behavior, states, and action language without creating migration pressure or spending provider quota.
- **Consequences:** Prototype commands do not persist, non-Spain trip detail routes remain deferred, and real globe/map/provider behavior is explicitly reserved for Phase 3.
- **Reversal plan:** Replace fixture adapters one vertical slice at a time after approval; the static assets and routes can be removed without database changes.
- **Related files/issues:** `components/v2/v2-prototypes.tsx`, `components/v2/v2-fixtures.ts`, `generated/PHASE_02_STATIC_PROTOTYPES_ACCEPTANCE.md`

### 2026-07-16 — Isolate and lazy-load map providers

- **Context:** Phase 3 needs a globe-to-detailed-map transition without loading two renderers, leaking provider ownership, or committing paid credentials.
- **Options considered:** One shared map component; mount both providers and hide one; separate adapters with dynamic imports and explicit fixture contracts.
- **Decision:** Keep MapLibre and Google in separate client adapters, dynamically import each at its point of use, and unmount one before mounting the other.
- **Reason:** This preserves provider boundaries, reduces initial work, avoids hidden paid map mounts, and gives each provider an independent fallback.
- **Consequences:** The dashboard coordinates selection and handoff state; later real-data integration must adapt API data into the existing map contract rather than bypassing it.
- **Reversal plan:** Replace either adapter independently while retaining the shared map data contract and fallback surface.
- **Related files/issues:** `components/v2/maps/maplibre-globe.tsx`, `components/v2/maps/google-trip-map.tsx`, `generated/PHASE_03_MAP_SPIKE_ACCEPTANCE.md`

### 2026-07-16 — Keep provider URLs and Google credentials environment-controlled

- **Context:** The Phase 3 machine has no approved Google API key/map ID, and the MapLibre demo style is not a production service commitment.
- **Options considered:** Hardcode demo/provider values; add repository credentials; require environment configuration and fail gracefully.
- **Decision:** Read MapLibre style, Google key, Google map ID, and external Maps base URL from public environment variables. Use the official MapLibre demo style only in the isolated local V2 environment and exercise Google's keyless fallback.
- **Reason:** This obeys secret/provider controls and prevents an experimental style or unapproved key from becoming an implicit production dependency.
- **Consequences:** Live Google rendering remains a Phase 3 acceptance item pending an approved restricted key; local development remains usable through places/coordinates/external links.
- **Reversal plan:** Supply separately restricted environment values for an approved environment; no code or database change is required.
- **Related files/issues:** `.env.local-isolation.example`, `operations/COST_AND_PROVIDER_CONTROLS.md`, `generated/PHASE_03_MAP_SPIKE_ACCEPTANCE.md`

### 2026-07-16 — Add owner-scoped places and trip-scoped associations

- **Context:** Approved globe, trip-map, and place-picker screens require stable destinations and reusable places, while current timeline records contain only optional text, URLs, and coordinates.
- **Options considered:** Repurpose legacy fields; create a global provider cache; add owner-scoped places plus trip associations and nullable legacy links.
- **Decision:** Add `Place`, `TripPlace`, and `TripDestination`; keep user-owned and provider-derived fields separate; add nullable plan/item place links; leave every legacy location unbackfilled until explicitly confirmed.
- **Reason:** This is the smallest additive model that supports reuse and provider refresh without guessing ownership or invalidating current API data.
- **Consequences:** Provider IDs deduplicate only within an owner boundary, trip labels/categories remain user-owned, provider snapshots are refreshable, and Phase 5 must adapt search results into this contract.
- **Reversal plan:** Reverse timeline `0007` before trips `0002`; all legacy location fields remain available and unchanged.
- **Related files/issues:** `generated/DATABASE_GAP_ANALYSIS.md`, `generated/PHASE_04_BACKEND_GAPS_ACCEPTANCE.md`

### 2026-07-16 — Keep Phase 4 APIs compatible and derived

- **Context:** V2 needs globe/map/dashboard data while legacy clients depend broadly on `/api/v1/` trip and timeline responses.
- **Options considered:** Introduce `/api/v2/`; add stored dashboard fields; add new `/api/v1/` resources/aggregates over current models and services.
- **Decision:** Add new `/api/v1/` globe, destination, place, map-data, and trip-scoped dashboard endpoints. Continue using existing timeline ordering, today, gap, warning, and permission services.
- **Reason:** New endpoints do not change legacy response shapes, and derived data avoids a second source of truth.
- **Consequences:** The client must select the current trip; map data exposes unlinked legacy locations as fallbacks; no traffic, weather, route, or countdown claims are persisted.
- **Reversal plan:** Remove V2 consumers and new endpoints independently; legacy endpoints and tables remain intact.
- **Related files/issues:** `generated/CURRENT_API_INVENTORY.md`, `migration/04_API_AND_FRONTEND_MIGRATION.md`

### 2026-07-16 — Start media on the private local volume

- **Context:** Phase 5 needs a real media gallery, while repository rules specify local mounted storage initially and the target direct-upload/object-storage lifecycle is not yet approved.
- **Options considered:** Add MinIO and a worker immediately; continue using generic timeline attachments; add a separate private media model over the isolated backend volume.
- **Decision:** Add `MediaAsset` with owner/trip/place metadata, validated synchronous originals, authenticated upload/stream/delete endpoints, and no public media route.
- **Reason:** This delivers the approved vertical slice without idle storage infrastructure or weakening object permissions.
- **Consequences:** Uploads traverse Django, files are immutable after creation, photo dimensions are synchronous, and video derivatives/recaps/quotas remain deferred.
- **Reversal plan:** Remove V2 consumers first; reverse attachments `0004` only while empty or after explicit file preservation/reconciliation.
- **Related files/issues:** `architecture/MEDIA_AND_RECAP.md`, `generated/PHASE_05_REAL_DATA_INTEGRATION_ACCEPTANCE.md`

### 2026-07-16 — Cache weather in non-persistent Redis

- **Context:** The current-trip dashboard needs optional current conditions with freshness and provider attribution, but weather is derived and should not become trip state.
- **Options considered:** Fetch Open-Meteo directly from the browser; persist observations; mediate through Django and cache by rounded coordinates/timezone.
- **Decision:** Add an environment-controlled Open-Meteo adapter and `django-redis` cache with a 30-minute default TTL. Return explicit `no_location` or `provider_error` states and never synthesize conditions.
- **Reason:** Backend mediation controls provider behavior, protects future credentials, limits calls, and gives every client one stable contract.
- **Consequences:** Redis is now a healthy internal-only V2 service; cache loss is harmless and observations include fetch/expiry times and attribution.
- **Reversal plan:** Clear/stop Redis and leave `REDIS_URL` empty to use local-memory cache; remove the weather consumer/endpoint without schema changes.
- **Related files/issues:** `operations/COST_AND_PROVIDER_CONTROLS.md`, `generated/PHASE_05_REAL_DATA_INTEGRATION_ACCEPTANCE.md`

### 2026-07-16 — Use V2 as the normal path while retaining direct rollback routes

- **Context:** Post-migration review found normal actions returning users to legacy trip/timeline pages even though the V2 product pages were active.
- **Options considered:** Remove legacy routes; keep all legacy links visible; make V2 the navigation/default path and retain direct legacy URLs for parity rollback.
- **Decision:** Default login, `/dashboard`, trip create/edit, and timeline create/edit to `/v2`; hide visible legacy tool links unless `NEXT_PUBLIC_SHOW_LEGACY_TOOLS=1`; retain direct legacy routes through Phase 6.
- **Reason:** Users stay within the new experience while the upgrade protocol still has a reversible parity path.
- **Consequences:** Legacy secondary timeline tools remain reachable only by direct URL or the explicit operator flag until their V2 parity is accepted.
- **Reversal plan:** Set the operator flag for visible links or restore the old default redirects without changing stored data.
- **Related files/issues:** `generated/CURRENT_FRONTEND_INVENTORY.md`, `.env.local-isolation.example`

### 2026-07-16 — Keep place recovery credential-free and user-confirmed

- **Context:** Google credentials are intentionally absent in local development, but users still need to add locations from shared map links.
- **Options considered:** Require Google Places; follow arbitrary redirect URLs server-side; parse embedded public URL metadata and require manual confirmation.
- **Decision:** Add a trip-authorized URL verifier that performs no network lookup, recognizes common Google/Apple/OpenStreetMap formats, normalizes coordinates to six decimals, and returns explicit unresolved/short-link states. Google autocomplete remains an optional restricted-key enhancement.
- **Reason:** The fallback works without billing or SSRF exposure and never treats inferred text as unreviewed provider truth.
- **Consequences:** Google short links must be expanded by the user; name/address fields remain editable before saving.
- **Reversal plan:** Replace the resolver with an approved provider-backed server adapter later while preserving the response contract.
- **Related files/issues:** `apps/timeline/services/maps.py`, `operations/COST_AND_PROVIDER_CONTROLS.md`

### 2026-07-16 — Coordinate rotating JWT refreshes in the BFF

- **Context:** Access and browser cookie lifetimes disagreed, and concurrent requests could reuse a refresh token immediately after rotation/blacklisting and clear an otherwise valid session.
- **Options considered:** Disable rotation; expose tokens to browser JavaScript; align lifetimes and share rotation results inside the server proxy.
- **Decision:** Use 15-minute access and 30-day refresh lifetimes, retain rotation/blacklisting, share in-flight refreshes, and keep successful old-token results for a bounded 15-second concurrency grace period.
- **Reason:** This preserves HttpOnly cookies and blacklist semantics while making parallel V2 page requests deterministic.
- **Consequences:** Only a backend-confirmed `401` ends the client session; transient provider/network errors do not prove logout.
- **Reversal plan:** Remove the grace cache only if refresh rotation is disabled or moved to a centralized session service.
- **Related files/issues:** `lib/server/backend-proxy.ts`, `config/settings/base.py`

### 2026-07-16 — Make timeline editing the primary place workflow

- **Context:** Phase 5 exposed trip places and timeline editing as separate workflows, while travel legs still required duplicate city and terminal text fields and could not reference two structured endpoints.
- **Options considered:** Keep standalone place management primary; embed location snapshots in timeline rows; add structured endpoint references while retaining legacy text fallbacks.
- **Decision:** Single-location plans reference one reusable place; travel legs and transfers reference nullable origin/destination places. Timeline forms resolve existing, Google, Maps URL, or manual places inline and attach confirmed places to the trip automatically. Text-only values remain supported and are never converted without confirmation.
- **Reason:** Users manage bookings and movements through the timeline, while normalized places remain available for maps, memories, reuse, and destination confirmation without becoming a second required workflow.
- **Consequences:** Endpoint locality drives compact route titles, generated departure/arrival occurrences point at their physical places, standalone place creation is secondary, and inferred globe destinations require explicit confirmation.
- **Reversal plan:** Remove the V2 endpoint picker and reverse timeline `0008` before trips `0003`; all pre-existing place, name, address, URL, and coordinate fields remain intact.
- **Related files/issues:** `components/forms/place-endpoint-field.tsx`, `apps/timeline/services/plan_sync.py`, `generated/PHASE_05_REAL_DATA_INTEGRATION_ACCEPTANCE.md`

### 2026-07-17 — Deduplicate only high-confidence custom place identities

- **Context:** Reusing the same custom/Maps-derived airport across departures, arrivals, and transfers created one saved place per use because only provider IDs had an identity rule.
- **Options considered:** Collapse names in the frontend; merge all equal names; add a new persistent fingerprint; reuse exact normalized identities in the owner place service and consolidate existing exact-coordinate duplicates.
- **Decision:** Keep provider-ID identity unchanged. For custom places, reuse exact owner plus normalized-name/coordinate matches, or normalized-name plus address/locality identity when coordinates are absent. Consolidate only exact located duplicates and redirect every trip, timeline, destination, and media reference.
- **Reason:** Users see one physical place without incorrectly merging common names such as “Central Station” across different locations.
- **Consequences:** Repeated timeline use no longer expands Saved Trip Places; materially different coordinates remain separate. The cleanup is data-consolidating and cannot recreate meaningless duplicates on migration reversal.
- **Reversal plan:** Restore `/tmp/trippy-v2-pre-place-dedup-20260717.dump` if the cleanup must be undone; reversing `trips.0004` only changes migration state.
- **Related files/issues:** `apps/trips/services/places.py`, `trips.0004_merge_duplicate_custom_places`, `generated/PHASE_05_REAL_DATA_INTEGRATION_ACCEPTANCE.md`

### 2026-07-17 — Restore read-first item parity and separate the trip library from dashboard selection

- **Context:** The four-screen V2 specification combined trip overview, timeline, place, and map concerns and did not separately inventory the legacy trip library or timeline item detail resources.
- **Options considered:** Keep the form as the V2 item detail; send missing workflows to legacy pages; add V2 detail primitives and a neutral V2 trip library while retaining legacy only as rollback.
- **Decision:** Make `/v2/trips` a neutral searchable library, make timeline item routes read-first with explicit edit mode, and expose existing booking facts, legs, links, checklists, attachments, and generated moments through shared V2 detail components.
- **Reason:** Existing stored behavior remains usable without making a dense edit form the inspection experience or allowing a dashboard selection to redefine the Trips navigation destination.
- **Consequences:** Normal navigation stays within V2; every access role can open item details; editor/owner-only mutations remain permission-gated; print, sharing, timeline filtering, and manual reorder remain tracked parity decisions rather than silently removed functionality.
- **Reversal plan:** Restore the previous V2 route compositions without changing API or database state; direct legacy routes remain available through Phase 6.
- **Related files/issues:** `generated/TRIPPY_TRIP_TIMELINE_PARITY_AUDIT.md`, `components/v2/v2-trips.tsx`, `components/v2/v2-timeline-edit.tsx`, `components/v2/v2-detail-components.tsx`

### 2026-07-17 — Stabilize the full-stage dashboard globe interaction

- **Context:** A latitude-changing MapLibre globe drag changes apparent planet scale at the same zoom and made vertical drag look like an unintended zoom. The dashboard canvas also stopped at the left overlay boundary, and the trip library was bottom-anchored away from the selected trip.
- **Options considered:** Leave native two-axis pan; continuously rewrite latitude through `transformConstrain`; make the reference dashboard globe non-interactive; use a dashboard-specific horizontal orbit gesture with explicit tilt and bounded zoom.
- **Decision:** Let the live MapLibre canvas span the complete dashboard stage, constrain single-pointer dashboard drag to horizontal orbit at the composed latitude, retain dedicated tilt and zoom controls, and stack the trip library immediately after the selected/current trip card. Use a gradual atmospheric veil and restrained satellite paint instead of a hard top mask.
- **Reason:** This preserves the reference composition without coupling vertical movement to MapLibre's latitude-dependent planet scale.
- **Consequences:** Globe scale remains stable during vertical pointer movement, close/far framing stays deterministic, and the map can visually continue behind the information rail. Full two-axis map exploration remains available in non-dashboard map contexts; the dashboard intentionally behaves as a composed travel-world hero.
- **Reversal plan:** Restore native dashboard `dragPan`, the offset provider boundary, and bottom-anchored trip library without changing any API or persisted data.
- **Related files/issues:** `components/v2/maps/maplibre-globe.tsx`, `components/v2/maps/maps.module.css`, `components/v2/v2-prototypes.module.css`

### 2026-07-17 — Treat dashboard globe framing as a cropped background composition

- **Context:** A full-sphere far limit and canvas-centered planet made the dashboard read as a map widget rather than the background composition in reference 01. The first horizontal-orbit implementation also translated the canvas during drag before committing the geographic camera.
- **Options considered:** Keep a centered full-sphere range; use CSS translation as drag feedback; use real camera changes only on release; render live geographic camera changes on animation frames and offset the projection with responsive padding.
- **Decision:** Keep the opening camera at `2.55`, constrain dashboard zoom to `2.45–3.10`, bias the projected planet right and slightly down with responsive MapLibre padding, and progressively increase that padding above the opening zoom so the near-limit scale exits right and down while the left edge stays beneath the cards. Update longitude live during held horizontal drag. Use a localized atmospheric cap for the raster polar cutoff, a separate perimeter veil for page integration, and a lifted-shadow raster treatment for light blue water with restrained land color.
- **Reason:** The globe remains a stable, interactive travel-world background while detailed inspection remains the responsibility of trip maps.
- **Consequences:** The dashboard never presents a small centered full globe. Horizontal dragging rotates geography immediately, vertical dragging remains neutral, and responsive resize/reset restores the intended offset. The atmospheric cap intentionally obscures only the unsupported polar edge.
- **Reversal plan:** Restore the previous zoom bounds, remove dashboard padding, and return to a centered camera without changing trip or destination data.
- **Related files/issues:** `components/v2/maps/maplibre-globe.tsx`, `components/v2/maps/maps.module.css`, `design/MAP_VISUAL_SPEC.md`

### 2026-07-17 — Restore scale-stable two-axis dashboard orbit

- **Context:** Follow-up review requested direct vertical globe rotation, a slightly closer near limit, sharper satellite detail, no mouse-wheel overshoot/snapback, and smoother center displacement while zooming. MapLibre's globe projection must change raw Mercator zoom by latitude to preserve the same visible planet size, so pinning raw zoom made vertical orbit look like unintended scaling.
- **Options considered:** Keep vertical drag neutral; map vertical drag to pitch; accept native raw-zoom behavior; pin raw zoom during gestures; normalize dashboard controls to apparent zoom while allowing MapLibre's internal latitude compensation.
- **Decision:** Orbit longitude and latitude directly for pointer and directional-pad input, clamp dashboard latitude to `-55–72`, and treat `2.45–3.25` as the user-facing apparent zoom range. Use `transformCameraUpdate` to enforce that apparent range while allowing raw Mercator zoom to vary by latitude. Disable native dashboard wheel/double-click zoom and replace it with dashboard-owned easing that animates apparent zoom and responsive padding together. Keep a broader internal raw zoom range, increase tile cache coverage, and fade raster tiles to reduce fast-orbit blank sectors. Restore moderate raster contrast and source color while retaining a limited shadow lift and restrained final saturation.
- **Reason:** Users can rotate the globe naturally on both axes without the old apparent zoom defect, mouse zoom no longer exceeds the visible limits before snapping back, and the reference offset slides with the zoom instead of jumping after the gesture.
- **Consequences:** Raw `map.getZoom()` is no longer the dashboard contract; tests and diagnostics should read normalized apparent zoom from the provider dataset. Detailed trip inspection still belongs on trip maps.
- **Reversal plan:** Remove the dashboard apparent-zoom transform and custom wheel/double-click handlers, restore the `3.10` maximum, and return the prior raster/cache values without changing data or APIs.
- **Related files/issues:** `components/v2/maps/maplibre-globe.tsx`, `components/v2/maps/maps.module.css`, `design/MAP_VISUAL_SPEC.md`

### 2026-07-17 — Increase the dashboard globe near inspection step

- **Context:** The dashboard globe's previous apparent zoom ceiling of `3.25` was stable but still slightly too distant for the composed reference view.
- **Options considered:** Raise the raw MapLibre maximum; jump to a large inspection zoom; add a smaller extension to the existing apparent zoom range.
- **Decision:** Keep the raw internal ceiling at `4.0` and raise only the normalized dashboard near limit from `3.25` to `3.45`.
- **Reason:** The opening-to-near range was `0.70`; adding `0.20` gives roughly one extra quarter-step of zoom travel and about a 15% larger apparent globe diameter. At the equator, the internal compensated raw zoom remains below `4.0`, preserving the current latitude-stable clamp model.
- **Consequences:** Zoom buttons and wheel gestures now settle at apparent `3.45`; existing responsive padding continues to slide the composition down-right at the near limit.
- **Reversal plan:** Restore `DASHBOARD_MAX_ZOOM` to `3.25` without touching map data or APIs.
- **Related files/issues:** `components/v2/maps/maplibre-globe.tsx`, `design/MAP_VISUAL_SPEC.md`

### 2026-07-17 — Soften dashboard globe side limbs without center haze

- **Context:** At the closer dashboard crop, the left and right globe edges contrasted too sharply against the pale page background.
- **Options considered:** Add narrow canvas pseudo-elements; rely only on MapLibre sky; tune native sky/fog properties and fold side softening into the existing broad perimeter veil.
- **Decision:** Increase dashboard MapLibre sky/horizon/atmosphere blending and add low-opacity side radial gradients to the existing perimeter veil. Avoid independent masked side elements after validation showed visible rectangular banding.
- **Reason:** The final approach softens the limb transition without placing a visible fog sheet over the globe face or creating hard overlay artifacts.
- **Consequences:** The edge reads more atmospheric at the close crop while central terrain and water retain contrast.
- **Reversal plan:** Restore the previous `map.setSky` dashboard object and remove the side radial gradients from the dashboard provider veil.
- **Related files/issues:** `components/v2/maps/maplibre-globe.tsx`, `components/v2/maps/maps.module.css`, `design/MAP_VISUAL_SPEC.md`

### 2026-07-17 — Extend near globe zoom to the requested quality threshold

- **Context:** The `3.45` apparent zoom ceiling was stable, but the dashboard globe still needed one more close inspection step if raster quality and latitude compensation could hold.
- **Options considered:** Keep `3.45`; increase to `3.65` for a measured 15% apparent diameter increase; push closer to `3.70+` for roughly 20% or more.
- **Decision:** Raise the normalized dashboard max from `3.45` to `3.65` and widen the internal raw MapLibre max from `4.0` to `4.25`.
- **Reason:** `3.65` is a `+0.20` zoom change, which is `2^0.20` or about 15% larger than the previous near crop. It meets the lower end of the request while avoiding the more aggressive crop and raw zoom values of a 20%+ change.
- **Consequences:** Near-limit globe inspection is closer while still using the same apparent-zoom clamp and responsive offset model.
- **Reversal plan:** Restore `DASHBOARD_MAX_ZOOM` to `3.45` and `DASHBOARD_MAX_MAP_ZOOM` to `4.0`.
- **Related files/issues:** `components/v2/maps/maplibre-globe.tsx`, `design/MAP_VISUAL_SPEC.md`

### 2026-07-17 — Add one more conservative dashboard globe zoom step

- **Context:** After reviewing the `3.65` limit, the dashboard could support one more near-inspection step because the raster source advertises tile zooms well above the current dashboard range and the visual risk is composition rather than source resolution.
- **Options considered:** Keep `3.65`; raise to `3.80`; raise to `3.85`; push to `4.0+`.
- **Decision:** Raise the normalized dashboard max from `3.65` to `3.85` and widen the internal raw MapLibre max from `4.25` to `4.45`.
- **Reason:** `3.85` is roughly 15% larger than `3.65` and stays below the more map-like `4.0+` range. The raw ceiling gives latitude compensation room near the equator without changing the user-facing apparent zoom contract.
- **Consequences:** The dashboard globe can inspect closer while retaining the existing offset, card-underlap, and apparent-zoom clamp model. Browser screenshot validation is still required before increasing beyond this.
- **Reversal plan:** Restore `DASHBOARD_MAX_ZOOM` to `3.65` and `DASHBOARD_MAX_MAP_ZOOM` to `4.25`.
- **Related files/issues:** `components/v2/maps/maplibre-globe.tsx`, `design/MAP_VISUAL_SPEC.md`

### 2026-07-20 — Rebalance dashboard satellite color and center haze

- **Context:** At the closer dashboard crop, the globe center looked too faded and clouded. The desired target is clear but calm satellite color: shallow blue water, readable green terrain, warm desert detail, and soft edges.
- **Options considered:** Keep the low-saturation atmospheric pass; remove the atmosphere entirely; increase source saturation and contrast while reducing only the center-facing haze.
- **Decision:** Raise dashboard raster saturation and contrast modestly, reduce hue rotation and shadow lift, lower MapLibre atmosphere blending, and soften the CSS veil values so atmospheric smoothing remains primarily at the globe limb and top page transition.
- **Reason:** The issue is visual flattening, not tile resolution. Adjusting paint and veil balance restores geography definition without changing tile sources, markers, camera behavior, or trip data.
- **Consequences:** Central terrain and water read more life-like while edge blending stays in place. Screenshot validation is still required when Playwright can run unsandboxed again.
- **Reversal plan:** Restore the previous dashboard `setSky` values, satellite raster paint values, and dashboard provider pseudo-element opacity/blur values.
- **Related files/issues:** `components/v2/maps/maplibre-globe.tsx`, `components/v2/maps/maps.module.css`, `design/MAP_VISUAL_SPEC.md`

### 2026-07-20 — Offset selected dashboard destinations within the globe view

- **Context:** Clicking a destination rotated the dashboard globe so the location appeared too low in the composition, especially for southern Europe and Mediterranean trips.
- **Options considered:** Move the whole dashboard globe; change dashboard padding globally; keep the base layout and offset only the destination-focus camera rotation.
- **Decision:** Add a responsive destination-focus center offset. Desktop focus rotates the camera slightly east and south of the selected coordinates, with smaller offsets for tablet and mobile, so the selected marker lands higher and left in the composed view.
- **Reason:** The desired behavior is a different location placement after selection, not a new dashboard globe layout. Camera rotation keeps the default stage, cards, controls, and zoom model intact.
- **Consequences:** Marker focus should feel closer to the reference composition while reset still returns to the original dashboard globe camera.
- **Reversal plan:** Remove `dashboardDestinationFocusCenter` and restore the previous selected-destination camera center.
- **Related files/issues:** `components/v2/maps/maplibre-globe.tsx`, `design/MAP_VISUAL_SPEC.md`

### 2026-07-20 — Make timeline the primary planning workflow

- **Context:** The V2 trip page had working destinations, places, maps, and timeline data, but the UI still made users reason about separate implementation objects.
- **Options considered:** Make users save places first; nest every place under a destination; keep independent panels; use a layered guide model with timeline as the primary workflow.
- **Decision:** Use the layered model: destinations are broad route/globe stops, places are exact reusable points, and timeline items assign places to travel roles. Creating/editing timeline items remains the primary place creation path.
- **Reason:** The backend already resolves confirmed endpoint refs into owner places and trip-place associations. Reframing the UI around the timeline avoids duplicate work and matches how users plan trips.
- **Consequences:** Trip detail now emphasizes guide health, day-grouped timeline actions, exact place usage, route destinations, and type-specific item detail sections. Standalone place saving remains an optional library tool.
- **Reversal plan:** Restore the prior trip overview composition and generic detail grouping without changing API or database state.
- **Related files/issues:** `components/v2/v2-trip.tsx`, `components/v2/v2-timeline-edit.tsx`, `components/forms/place-endpoint-field.tsx`

### 2026-07-21 — Make V2 the production navigation surface

- **Context:** The V2 application was otherwise integrated, but `/v2` was still development-gated, the old Dashboard/Globe wording duplicated the same globe-first experience, legacy trip/today/print/sharing entry points could still show old screens, and route changes could appear idle while client chunks or data loaded.
- **Options considered:** Keep V2 preview-only and link users to mixed legacy/V2 routes; keep Dashboard and Globe as duplicate product pages; remove all legacy routes; promote V2 routes while retaining compatibility redirects.
- **Decision:** Remove the production 404 gate from the V2 segment, name the `/v2` home route Globe, make `/v2/globe` redirect to `/v2`, hide the development-only component catalog outside development, add V2-native print and sharing routes, redirect replaced legacy routes to V2, and add V2 loading/progress surfaces for route and auth transitions.
- **Reason:** Normal production navigation should stay in one upgraded UI without duplicate destinations, while old URLs remain compatible through redirects.
- **Consequences:** `/trips`, `/today`, trip detail, trip edit, timeline create/detail, print, and sharing legacy paths now hand off to V2. The primary `/v2` nav item is Globe.
- **Reversal plan:** Restore the legacy page files or reintroduce the V2 production gate without changing backend state or migrations.
- **Related files/issues:** `app/v2/layout.tsx`, `app/v2/globe/page.tsx`, `components/v2/v2-print.tsx`, `components/v2/v2-sharing.tsx`, `components/v2/v2-ui.tsx`, `components/ui/route-loading.tsx`, `components/layout/auth-guard.tsx`
