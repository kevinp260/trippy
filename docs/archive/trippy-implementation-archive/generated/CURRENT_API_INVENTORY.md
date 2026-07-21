# Current API Inventory

All backend endpoints are rooted at `/api/v1/`. Unless noted, they require a JWT-authenticated user and the configured email-verification permission. The browser client reaches them through Next.js `/api/proxy/*` route handlers.

## Endpoint inventory

| Method/path | Auth/permission | Request/response | Current consumers | Compatibility risk / V2 action |
|---|---|---|---|---|
| `GET /health/` | Public | `{"status":"ok"}` | Frontend/Compose health checks | Preserve unchanged |
| `POST /auth/register/` | Public | User registration; user, verification state, optional tokens | Landing/register | Preserve |
| `POST /auth/login/` | Public | Login identifier/password; access/refresh JWTs or verification error | Landing/login | Preserve through BFF |
| `POST /auth/refresh/` | Public with refresh token | Rotated access/refresh token data | Next.js proxy | Preserve |
| `POST /auth/logout/` | Authenticated | Refresh token; `204` after blacklist | App shell | Preserve |
| `GET /auth/me/` | Authenticated | User profile and verification state | Auth provider | Preserve |
| `POST /auth/resend-verification/` | Public/auth-aware | Optional login; generic response | Verification screens | Preserve anti-enumeration response |
| `GET /auth/verify-email/{key}/` | Public | Redirect to frontend login result | Email link | Preserve |
| `GET /trips/` | Authenticated collaborator | Paginated trips; `search`, `ordering`, `status=draft/upcoming/past` | Trips page | Preserve pagination and fields; add optional summaries compatibly |
| `POST /trips/` | Authenticated | `TripSerializer`; owner assigned server-side | New trip | Preserve |
| `GET /trips/{id}/` | Collaborator | `TripSerializer` | Edit/sharing | Preserve |
| `PUT/PATCH /trips/{id}/` | Owner/editor | `TripSerializer` | Trip edit | Preserve |
| `DELETE /trips/{id}/` | Owner/editor | `204` | No current primary UI flow found | Preserve permission behavior |
| `GET /trips/{id}/timeline/` | Collaborator | Trip plus gap-enriched items; filters `q`, `type`, `status`, booleans and `view` | Trip detail, plan form, item detail | Core compatibility contract; preserve |
| `POST /trips/{id}/timeline/` | Owner/editor | Legacy direct item create | Existing compatibility path | Keep while plan-based UI remains primary |
| `POST /trips/{id}/timeline/reorder/` | Owner/editor | Full ordered item UUID list; returns manual timeline | Trip detail | Preserve all-items validation |
| `GET /trips/{id}/summary/` | Collaborator | Calculated next item, warnings, totals, date range, type counts | Available API; overview composes it | Candidate input for V2 dashboard |
| `GET /trips/{id}/overview/` | Collaborator | Trip, summary, gap-enriched timeline | Trip detail/new/print | Reuse and extend only with optional fields |
| `GET /trips/globe/` | Collaborator | All accessible trips plus ordered destinations | Phase 5 globe dashboard | New additive Phase 4 aggregate; no legacy response changed |
| `GET/POST /trips/{id}/destinations/` | Read collaborator; mutation owner/editor | Ordered general destinations with effective coordinates and optional place | Phase 5 globe/trip header | New additive Phase 4 resource |
| `GET/PATCH/DELETE /trips/{id}/destinations/{destination_id}/` | Read collaborator; mutation owner/editor | Retrieve/update/remove one trip-scoped destination | Phase 5 destination management | New additive Phase 4 resource |
| `GET/POST /trips/{id}/places/` | Read collaborator; mutation owner/editor | Trip-place associations; create a custom/provider place or reuse `place_id` | Phase 5 place picker/map | New additive Phase 4 resource; provider records are owner-scoped |
| `POST /trips/{id}/places/verify-url/` | Collaborator with trip access | Provider/status plus embedded name, address, and six-decimal coordinates; no external lookup | V2 place and timeline forms | Additive credential-free fallback; short redirect URLs return an explicit expansion requirement |
| `GET/PATCH/DELETE /trips/{id}/places/{trip_place_id}/` | Read collaborator; mutation owner/editor | Retrieve/update/remove trip label/category/order; associated place identity is immutable | Phase 5 place management | New additive Phase 4 resource |
| `GET /trips/{id}/destination-candidates/` | Collaborator with trip access | Located, timeline-linked place localities not already confirmed as destinations | Trip detail destination confirmation | Derived only; never promotes home airports or layovers automatically |
| `GET /trips/{id}/map-data/` | Collaborator | Trip destinations, selected places, and unlinked legacy timeline locations, including name-only records | Phase 5 detailed map | New additive aggregate; explicitly retains legacy fallback data without guessing coordinates |
| `GET /trips/{id}/dashboard/` | Collaborator | Date/timezone, trip, derived summary, today items, current lodging | Phase 5 current-trip dashboard | New additive aggregate; stores no derived dashboard fields |
| `GET /trips/{id}/weather/` | Collaborator | Current Open-Meteo conditions, coordinate source, cache state, freshness, attribution, or explicit unavailable reason | Phase 5 current-trip dashboard | Redis-cached provider adapter; no weather persistence or fabricated fallback values |
| `GET /trips/{id}/calendar/` | Collaborator | `text/calendar` attachment | Trip detail download | Preserve |
| `GET /timeline-items/{id}/` | Collaborator | Expanded item, plan data, links/checklists/attachments/actions | Timeline item detail | Preserve |
| `PATCH /timeline-items/{id}/` | Owner/editor | Writable item fields; expanded item response | Detail/card status updates | Preserve |
| `DELETE /timeline-items/{id}/` | Owner/editor | `204` | Item detail | Preserve |
| `GET /timeline-items/today/` | Authenticated collaborator | `date`, `timezone`, ordered items; optional date/timezone query | Today page | Reuse for current-trip dashboard |
| CRUD `/timeline-plans/` and `/{id}/` | Read collaborator; mutation owner/editor | Nested legs, structured location/origin/destination references, placements, links, attachments, generated items | Plan detail/edit/delete | Existing flat text/UUID fields remain compatible; confirmed inline places attach to the trip transactionally |
| `GET/POST /trips/{trip_id}/plans/` | Read collaborator; create owner/editor | Nested plan list/create | New timeline plan | Preserve |
| `POST /timeline-items/{id}/links/` | Owner/editor | Label, URL, link type | Item detail | Preserve |
| `POST /timeline-plans/{id}/links/` | Owner/editor | Label, URL, link type | Plan detail | Preserve |
| `GET/PUT/PATCH/DELETE /links/{id}/` | Read collaborator; mutation owner/editor | Link record | Item detail delete; other methods API-ready | Preserve |
| `POST /timeline-items/{id}/checklist/` | Owner/editor | Text, done, due, order | Item detail | Preserve |
| `GET/PUT/PATCH/DELETE /checklist/{id}/` | Read collaborator; mutation owner/editor | Checklist record | Item detail toggle/delete | Preserve |
| `POST /timeline-items/{id}/attachments/` | Owner/editor | Multipart file and attachment type | Item detail | Preserve for documents |
| `POST /timeline-plans/{id}/attachments/` | Owner/editor | Multipart file and attachment type | Plan detail | Preserve for documents |
| `GET /attachments/{id}/download/` | Collaborator | Authorized stream; `inline=true` supported | Timeline cards/detail | Preserve object authorization when storage changes |
| `DELETE /attachments/{id}/` | Owner/editor | `204` | Item detail | Preserve |
| `GET/POST /trips/{id}/media/` | Read collaborator; create owner/editor | Paginated private media; multipart photo/video upload with optional saved trip place | Phase 5 memories gallery | Local private media contract; filters `place` and `media_type` |
| `GET/PATCH/DELETE /media/{id}/` | Read collaborator; mutation owner/editor | Media metadata retrieve/update/delete; uploaded file is immutable | Phase 5 memories gallery | Object permission follows the parent trip; deletion removes the private file |
| `GET /media/{id}/download/` | Collaborator | Authorized inline stream with `private, no-store` | Phase 5 gallery photo/video previews | Never expose media through a public static path |
| `GET/POST /trips/{id}/share-links/` | Owner only | Active links / create-or-reuse by role | Sharing panel | Preserve |
| `DELETE /share-links/{id}/` | Owner only | `204` | Sharing panel | Preserve |
| `GET /trips/{id}/members/` | Owner only | Owner plus memberships | Sharing panel | Preserve |
| `PATCH/DELETE /trips/{id}/members/{membership_id}/` | Owner only | Update role / remove | Sharing panel | Preserve |
| `POST /share/{token}/join/` | Authenticated | Trip and membership; expired links return `410` | Share join route | Preserve |

## Conventions

- List pagination is page-number based, defaults to 20, accepts `page_size`, and caps it at 100.
- DRF validation and generic `400` errors become `{"detail":"Validation failed.","errors":{...}}`. Other DRF errors keep their standard `detail` form.
- Document uploads allow PDF, PNG, JPEG, and WebP with an env-driven 20 MB limit. Media uploads allow validated JPEG, PNG, WebP, MP4, MOV, and WebM with a separate env-driven 100 MB limit.
- Object access is always filtered through accessible trips; mutation additionally checks editor/owner ability.

## Compatibility strategy

- Keep `/api/v1/` as the source of truth and add backward-compatible optional fields or new aggregate endpoints.
- Introduce `/api/v2/` only if a response must be materially incompatible; do not duplicate trip/timeline records.
- Place search remains provider-neutral until restricted Google credentials are approved. Media currently uses authenticated backend upload/download over the isolated local volume; signed direct upload belongs to a later object-storage phase.
- Timeline item/plan read and write contracts now accept an optional `place` UUID. Existing location name, address, Maps URL, and coordinate fields remain unchanged and continue to work when `place` is null.
