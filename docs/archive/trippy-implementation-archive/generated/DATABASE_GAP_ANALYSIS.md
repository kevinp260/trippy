# Database Gap Analysis

Phase 0 proposed no migrations. Phase 4 implemented the first two approved additive steps; Phase 5 added private media only after clone testing.

| V2 requirement | Existing model/field/service | Coverage | Actual gap | Candidate additive change for Phase 4 | Risk |
|---|---|---|---|---|---|
| Globe trip markers | `Trip.main_location`; item/plan coordinates; Phase 4 `TripDestination` | Covered for new/confirmed data | Legacy locations remain intentionally unbackfilled | Use destination CRUD and globe aggregate; confirm ambiguous locations in Phase 5 | Low; no guessed backfill |
| Globe arcs | Timeline origin/destination links and route names | Partial | No stable ordered destination graph at trip level | Derive from destinations/items first; store only associations, not rendered arc geometry | Low/medium |
| Structured places | Legacy fields plus Phase 4 `Place`, `TripPlace`, and nullable plan/item links | Covered at storage/API boundary | Provider search adapter is Phase 5 | Reuse owner-scoped provider IDs; keep retained provider fields refreshable | Medium; provider terms still apply |
| Google 2D trip map | Existing coordinates and Maps URL parsing | Good for known items | Not all items have coordinates; no place-level list endpoint | Aggregate existing coordinates, then add nullable place associations | Low if additive |
| External navigation | `build_google_maps_directions_url`, card search URLs | Covered | Optional travel-mode/source semantics only | Extend URL helper/API representation if approved; no Routes API | Low |
| Ticket/file access | Links and authenticated attachments | Covered for documents | Storage is local; no signed object URLs | Retain attachment contract behind future storage adapter | Medium storage rollout |
| Location-linked photos/videos | Phase 5 `MediaAsset` plus private local volume | Covered for original upload/gallery | No derivatives, quotas, object-store keys, resumable/direct upload, or async metadata extraction | Keep current authenticated local flow until object-storage lifecycle is approved | Medium; authorization covered, scale deferred |
| Direct S3-compatible upload | None | Missing | No upload authorization/finalize state | Add upload session/state fields or related model only with storage adapter | High |
| Recap output | None | Missing | No job/output association or processing state | Later `TripRecap`/job model after deterministic worker design | Medium/high; defer |
| Current-trip dashboard | `today`, overview/summary services, Phase 4 trip-scoped dashboard aggregate | Covered without current-trip guessing | Frontend selection and optional freshness metadata remain Phase 5 | Caller selects trip; endpoint derives date/today/lodging/next action | Low |
| Weather | Destination/place/legacy coordinates plus Phase 5 Open-Meteo adapter and Redis cache | Covered for current conditions | No forecast UI or offline stale-if-error policy | Keep derived/cache-only; add persistence only with a concrete offline requirement | Low |
| User travel buffer | Reminder type, checklist due time, `be_there_at` | Partial | No explicit user-set buffer semantics | Nullable settings model/field after UX approval | Low |
| Sharing/privacy | Memberships, expiring share links, object permissions | Covered | Media/place scoping must join the same authorization model | Apply existing trip permissions to every new object | Medium |
| Time gaps | Gap calculator service | Covered | None; values are derived | Do not persist | None |

## Candidate migration order

1. **Completed in Phase 4:** structured place and trip-place/destination concepts.
2. **Completed in Phase 4:** nullable associations from existing plans/items to places, with no deletion or repurposing of current location fields.
3. **Completed in Phase 5:** private local `MediaAsset` originals, metadata, trip/place association, and processing state.
4. Optional buffer settings and recap job/output models only after their flows are accepted.

Backfills must run against a fresh clone, compare row counts/ownership/attachments/API responses, and leave current text/URL/coordinate fields intact. Ambiguous place data must remain unlinked rather than be guessed.

## Rollback and remediation

- Early migrations remain additive and nullable.
- V2 reads must fall back to current location fields while new relations are absent.
- Provider data can be refreshed or detached without deleting user-owned labels/notes.
- Reversing the Phase 5 media migration drops media records; only do so while the table is empty or after separately preserving and reconciling source files.

## PostGIS decision

Do not add PostGIS. Current V2 needs markers, centering, and itinerary lines, all supported by decimal latitude/longitude. Reconsider only for server-side radius queries, spatial indexes, geofencing, or route geometry.
