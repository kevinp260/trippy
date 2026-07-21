# V2 Trip and Timeline Parity Audit

Date: 2026-07-17

## Scope

This audit compares the V2 upgrade kit, the legacy trip and timeline pages, and the implemented V2 routes. It focuses on the gaps that were hidden by treating the broad "trip detail/timeline" specification as one screen.

Sources reviewed:

- `design/SCREEN_SPECS.md`
- `design/COMPONENT_CATALOG.md`
- `architecture/MAPS_PLACES_WEATHER.md`
- `migration/04_API_AND_FRONTEND_MIGRATION.md`
- `implementation/PHASES.md`
- Legacy `/trips`, `/trips/[tripId]`, and `/trips/[tripId]/timeline/[itemId]` pages
- V2 `/v2/trips`, `/v2/trips/[tripId]`, and `/v2/trips/[tripId]/timeline/[itemId]` pages
- Current trip, place, timeline-plan, timeline-item, link, checklist, and attachment APIs

## Root gap in the upgrade kit

The kit correctly requires page-by-page inventory and parity, but its named screen set combines trip overview, timeline listing, place management, and compact map behavior into one "Trip detail/timeline" screen. It does not separately specify:

- A neutral trip library route.
- A read-first timeline item detail route.
- Booking metadata, notes, links, checklists, attachments, and generated plan moments.
- The boundary between an itinerary endpoint, a reusable saved place, and a globe destination.

Phase 2 implemented the four named prototype screens before these legacy sub-pages had their own static acceptance surfaces. Phase 5 then reused the forms but reduced timeline item detail to an editor. This did not satisfy the kit's own page-by-page parity rule.

## Route parity matrix

| Workflow | Legacy behavior | V2 behavior after remediation | Remaining disposition |
|---|---|---|---|
| Trip library | Paginated trip list with status context | `/v2/trips` is a neutral searchable/status-filterable library | Pagination is unnecessary for current data volume; add server pagination when volume requires it |
| Dashboard trip selection | Selects a trip for globe/map context | Remains dashboard-local and no longer changes where the Trips navigation item points | Accepted separation of dashboard context and library navigation |
| Trip overview | Dates, description, totals, next item, warnings, calendar, timeline, filters, reorder, print/share tools | V2 shows dates, status, destinations, description, totals, warnings, calendar export, timeline/gaps, map, places, and item actions | Search/filter/manual reorder and V2 styling for print/sharing remain explicit parity work |
| Timeline item read | Dense edit page also exposed most stored metadata | V2 opens a read-first detail workspace with explicit Edit item action | Accepted primary route |
| Timeline item edit | Direct item/plan forms | Existing validated plan/item forms remain embedded in V2 edit mode | Accepted; form visual cleanup may continue without changing contracts |
| Booking details | Provider, reference, cost, payment, notes | Shown in the overview fact grid | Accepted |
| Route legs | Stored plan legs and generated occurrences | Shown as ordered origin/destination legs with times and map links | Accepted |
| Links | CRUD for item or plan links | CRUD restored in V2 detail | Accepted |
| Checklist | CRUD and completion state | CRUD and completion restored in V2 detail | Accepted |
| Attachments | Upload, open, and delete for item or plan | Upload, open, and delete restored in V2 detail | Accepted |
| Generated moments | Plan occurrences visible through timeline context | Listed in item detail with status controls | Accepted |
| Print | Dedicated printable route | Legacy utility route still directly addressable | Keep until a V2 print surface passes acceptance |
| Sharing | Owner collaborator/share-link management | Legacy route still directly addressable | Keep until a V2 sharing surface passes permission and visual acceptance |

## Place lifecycle contract

The timeline is the primary workflow. Users do not need to save every place before creating an item.

1. A user creates or edits a stay, activity, transfer, flight, bus, train, or other timeline record.
2. For each physical endpoint, the user may reuse a saved trip place, choose a Google Places result, verify a supported Maps URL, or enter confirmed manual data.
3. Saving the timeline record resolves that confirmed endpoint to an owner-scoped `Place` and reuses or creates the trip-scoped `TripPlace` association in the same workflow.
4. Repeated use of the same high-confidence place identity does not create duplicate saved trip places.
5. A text-only fallback remains valid legacy/manual timeline data. It is not promoted to a structured place without confirmation.
6. Standalone "Save an unassigned place" remains optional for a place the user wants available before it is attached to an item.

This means the Saved/Manual switch in a timeline endpoint is not a requirement to pre-register a place. Saved means reuse; Manual/URL/Google means resolve and save during the item operation.

## Location object boundaries

| Object | Meaning | Created from | Used by |
|---|---|---|---|
| `Place` | Owner-scoped canonical physical location and provider snapshot | Confirmed Google, URL, coordinates, or manual location | Reuse across the owner's trips where explicitly associated |
| `TripPlace` | That place's membership, label, category, and order in one trip | Timeline confirmation or optional standalone save | Detailed map, endpoint picker, memories, saved trip places |
| Timeline item/plan/leg place links | The role a physical place plays in one booking or activity | Timeline create/edit | Itinerary, details, generated occurrences, external navigation |
| `TripDestination` | User-confirmed general locality represented on the globe | V2 trip overview destination panel, saved-place promotion, manual coordinate entry, or confirmed endpoint-locality suggestion | MapLibre globe markers, labels, and trip arcs |

A terminal can be a `TripPlace` without becoming a globe destination. A city can be a globe destination without being a departure terminal. Endpoint locality suggestions require confirmation so a home airport or layover is not silently counted as a visited destination.

The V2 trip overview now exposes this boundary directly through a persistent "Trip destinations" panel. It lists current globe destinations, promotes located saved trip places, accepts manual label/country/coordinate entries, and keeps derived timeline suggestions as a fast path when available.

## Map and provider behavior

- MapLibre owns the stylized globe and general confirmed destinations.
- Google Maps owns the detailed selected-trip map when configured.
- Google Places improves endpoint search but is not required for saved-place reuse, supported Maps URL verification, coordinates, or manual entry.
- Inside Trippy, connecting lines show itinerary sequence only. They are not road-accurate routes or traffic-aware guidance.
- External Google Maps links remain the navigation handoff.
- Google provider fields remain separate from user-owned labels/categories and must not become a cross-user provider cache.

## Component gap and remediation

The initial component catalog covered timeline cards, places, maps, media, and states but omitted primitives for existing detail records. V2 now includes:

- `V2DetailSection`
- `V2FactGrid` and `V2Fact`
- `V2ResourceList` and `V2ResourceRow`
- `V2ChecklistRow`
- `V2InlineEmpty`

These components are included in the development component library and used by the timeline detail workspace. They keep booking sections scannable without bringing back the legacy page's nested dense panels.

## Verification evidence

- `tsc --noEmit` passed in the isolated V2 frontend container.
- A clean one-off Next.js production build passed and included `/v2/trips`, `/v2/trips/[tripId]`, and `/v2/trips/[tripId]/timeline/[itemId]`.
- Authenticated Playwright confirmed that the Trips navigation target and loaded URL are both `/v2/trips`, independent of dashboard selection.
- Desktop Playwright loaded the neutral library, trip overview, all item-detail sections, explicit edit/view toggle, plan legs, link, checklist, attachment, generated moments, and metadata.
- Calendar export downloaded `V2 parity validation.ics`; checklist toggle/reset and link create/delete all returned successful responses.
- The 390x844 item-detail viewport had zero body/document horizontal overflow and no page errors. The only collected failed response was the expected pre-login `401` from `/api/auth/me`.
- The disposable verified account and all cascade-owned trip data were deleted after the check.

Screenshots:

- `screenshots/parity-audit/trip-library-desktop.png`
- `screenshots/parity-audit/trip-detail-desktop.png`
- `screenshots/parity-audit/item-detail-desktop.png`
- `screenshots/parity-audit/item-detail-mobile.png`

## Remaining parity work before legacy retirement

- Decide whether trip timeline search/filter and manual reorder are required in the first V2 cutover or can be deferred with product approval.
- Build and accept V2 sharing/collaborator management before hiding the legacy sharing route permanently.
- Verify the printable itinerary output and decide whether its utility styling is sufficient or needs a V2-specific print composition.
- Run Phase 6 permission, accessibility, performance, responsive, and data-integrity comparisons on these newly inventoried routes.
- Validate live Google Maps, Advanced Markers, and Places autocomplete only after restricted development credentials are supplied.

Until those checks pass, legacy routes remain rollback paths. Normal application navigation stays on V2 and does not use the legacy pages as part of the primary workflow.
