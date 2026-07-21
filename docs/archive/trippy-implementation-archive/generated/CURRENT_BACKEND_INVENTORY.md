# Current Backend Inventory

Inventory date: 2026-07-16. Baseline: `8ad97ac859039cea195481307a92c60cd8dc12f9`.

## Runtime and configuration

- Django 5.2.16, Django REST Framework 3.16.1, Python 3.13, and PostgreSQL 17.10 were verified in the isolated containers.
- Settings are split under `services/backend/config/settings/` into `base.py`, `dev.py`, `staging.py`, and `prod.py`; selection is through `DJANGO_SETTINGS_MODULE`.
- Installed project apps are `common`, `accounts`, `trips`, `timeline`, `attachments`, and `sharing`. Django admin is enabled, but no project model registrations were found.
- Datetimes use Django timezone support with storage in UTC. Trips and timeline records carry display timezone fields; the configured fallback is `Europe/Tirane` in the current local environment.
- Media uses private Django `FileSystemStorage` at `MEDIA_ROOT`. Document and media limits are separate; images are decoded for validation/dimensions and video container signatures are checked before storage.
- Redis backs the Django cache through `django-redis`. Open-Meteo current conditions are cached with coordinate source, fetch/expiry times, and attribution. There is no task queue, scheduler, S3 adapter, analytics SDK, or background worker.

## Authentication and permissions

- Django's standard `auth.User` is used with django-allauth email records.
- DRF authenticates API requests with SimpleJWT. The Next.js frontend stores access/refresh tokens in HttpOnly cookies and proxies authenticated calls through same-origin route handlers.
- Registration and login accept username/email; optional mandatory email verification is controlled by `REQUIRE_VERIFIED_EMAIL`.
- Default API permissions require authentication and, when enabled, a verified email.
- `TripResourcePermission` grants safe methods to owners, editors, and readers; mutation requires owner/editor access. Share-link and collaborator administration are owner-only.
- Share links use UUID tokens, expire after 24 hours by default, and can be revoked.

## Models

All project domain models inherit UUID primary keys plus `created_at` and `updated_at` from `UUIDTimeStampedModel`.

| Model/table | Purpose and important fields | Relationships/deletion | API/frontend use | V2 fit or gap |
|---|---|---|---|---|
| `auth.User` / `auth_user` | Account identity, username, email, password | Owns trips and sharing records; user deletion cascades owned trips/memberships | Auth UI and all ownership checks | Reuse; privacy-sensitive clone data |
| `Trip` / `trips_trip` | Title, description, optional dates, `main_location`, timezone, currency, cover image, visibility | Owner cascade; has destinations, selected places, plans, items, memberships, share links | Trips list/forms, overview, print, sharing | Strong base; Phase 4 adds related destinations/places without changing trip fields |
| `Place` / `trips_place` | Owner-scoped name/address/locality/country/manual coordinates plus provider ID, retained provider fields/types/locality/country, refresh timestamp | Owner cascade; referenced by trip places/destinations and optional timeline links | Phase 5 place reuse/search boundary | Added in Phase 4 and extended additively for endpoint locality; no global Google Places cache |
| `TripPlace` / `trips_tripplace` | Trip-specific label, notes, category, and sequence | Trip/place cascade; unique trip/place | Phase 5 selected-place list and detailed map | Added in Phase 4 |
| `TripDestination` / `trips_tripdestination` | Ordered general label/country/coordinates/source with optional place | Trip cascade; place uses `SET_NULL` | Phase 5 globe markers and trip destinations | Added in Phase 4; requires confirmed coordinates |
| `TimelinePlan` / `timeline_timelineplan` | Source plan for an itinerary concept; optional event windows, legacy place fields, nullable single/origin/destination structured places, route endpoints, provider/reference, cost/payment/status/order | Belongs to trip; places use `SET_NULL`; cascade to legs/generated items/links/attachments/placements | Create/edit plan form and generated timeline | Structured endpoints added; legacy fields preserved |
| `TravelLeg` / `timeline_travelleg` | Ordered route segments with text and structured origin/destination places, depart/arrive/be-there times, locations, Maps URL, provider/reference, timezone | Cascades with plan; endpoint places use `SET_NULL` | Nested plan form/API and generated occurrences | Structured endpoints added without backfilling ambiguous legacy text |
| `TimelineItem` / `timeline_timelineitem` | Rendered occurrence with type/kind/sequence, optional times, legacy place fields, nullable single/origin/destination structured places, route links, provider/reference, cost/status/order | Belongs to trip; optional plan/places; `SET_NULL` for places and route links | Timeline, Today, detail, print, gaps, tickets/maps | Structured endpoints added; legacy fields preserved |
| `TimelineOccurrencePlacement` / `timeline_timelineoccurrenceplacement` | Manual placement rule for generated occurrences | Cascades with plan; anchor item uses `SET_NULL`; unique by plan/kind/sequence | Plan editor and ordering services | Reuse; model currently has a duplicate `__str__`, with the second referencing nonexistent `display_title` |
| `TimelineItemLink` / `timeline_timelineitemlink` | Ticket, map, app, booking, website, or other URL | Belongs to exactly one item or plan by serializer validation; cascades | Timeline/detail ticket and link actions | Reuse; validate URL privacy/logging during V2 |
| `ChecklistItem` / `timeline_checklistitem` | Ordered task with completion and optional due time | Cascades with timeline item | Timeline item detail | Reuse; reminder/buffer behavior is not modeled separately |
| `TimelineItemAttachment` / `attachments_timelineitemattachment` | Ticket/booking/passport/map/other file plus name, MIME, size | Belongs to item or plan; cascades | Authenticated upload/download/delete | Reuse for documents; insufficient for photo/video media processing and place galleries |
| `MediaAsset` / `attachments_mediaasset` | Private photo/video, owner/trip/place, immutable file metadata, dimensions/duration/capture and processing state | Owner/trip cascade; place `SET_NULL`; post-delete removes local file | Phase 5 upload, place filtering, gallery, authorized stream, deletion | Synchronous originals only; derivatives, quotas, object storage, and recap jobs remain deferred |
| `TripMembership` / `sharing_tripmembership` | Reader/editor role and inviter | Trip/user cascade; inviter `SET_NULL`; unique trip/user | Sharing UI and permission queries | Reuse |
| `TripShareLink` / `sharing_tripsharelink` | Revocable expiring UUID invitation and role | Trip cascade; creator `SET_NULL` | Share/join UI | Reuse |

## Migration state

- Project migrations: trips through `0004`, timeline through `0008`, attachments through `0004`, and sharing through `0004`.
- The isolated V2 database has 67 applied migration records. The source backup remains at 61 migrations.
- Phase 5 added the media migration after successful apply/API-smoke/reverse testing on a disposable clone.
- PostgreSQL extensions contain only `plpgsql`; PostGIS is not installed.

## Services and behavior to preserve

- Timeline plan synchronization generates occurrences while retaining plan-level editing.
- Ordering supports chronological and manual views plus occurrence placement anchors.
- Gap calculation labels free time, tight gaps, and overlaps without storing duplicate gap values.
- Warning/summary services calculate missing information, next item, status totals, and tight gaps.
- Map helpers parse coordinates from common map URLs and build external Google Maps directions URLs.
- Calendar export produces an ICS file per trip.
- Signal handling clears placement anchors before timeline-item deletion.

## Validation evidence

- `pytest`: 68 tests passed in the isolated V2 backend container after the saved-place identity correction.
- Backend health: `GET /api/v1/health/` returned `200 {"status":"ok"}`.
- Before `trips.0004`, the affected trip had 6 custom places/associations. The cleanup retained the 3 exact physical places and preserved 1 plan, 4 leg, and 14 timeline-item structured references. Overall V2 core counts remain 4 users, 3 trips, 2 plans, 6 timeline items, and 2 travel legs.
