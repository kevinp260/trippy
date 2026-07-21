# Phase 4 Backend Gaps Acceptance

Phase 4 implements only the schema and API gaps proven by the approved Phase 2 screens and Phase 3 map contract. It does not connect V2 frontend fixtures, add media/weather/Routes infrastructure, or remove legacy behavior.

## Additive schema

- `Place`: owned by a user; user name/address/manual coordinates are separate from provider ID, formatted address, coordinates, types, and refresh timestamp.
- `TripPlace`: trip-specific label, notes, category, and sequence for a reusable place; unique per trip/place.
- `TripDestination`: ordered general destination with explicit coordinates or a located place, plus country/source metadata.
- `TimelinePlan.place` and `TimelineItem.place`: nullable `SET_NULL` associations. Existing location name, address, Maps URL, and coordinates are unchanged.
- Plain decimal coordinates remain sufficient; PostGIS was not added.

Migrations:

- `trips.0002_place_tripdestination_tripplace`
- `timeline.0007_timelineitem_place_timelineplan_place`

No data migration or automatic backfill exists. All legacy rows remain unlinked until a user or later reviewed workflow confirms a place.

## Compatible API contract

- `GET /api/v1/trips/globe/`
- `GET|POST /api/v1/trips/{trip_id}/destinations/`
- `GET|PATCH|DELETE /api/v1/trips/{trip_id}/destinations/{destination_id}/`
- `GET|POST /api/v1/trips/{trip_id}/places/`
- `GET|PATCH|DELETE /api/v1/trips/{trip_id}/places/{trip_place_id}/`
- `GET /api/v1/trips/{trip_id}/map-data/`
- `GET /api/v1/trips/{trip_id}/dashboard/?date=YYYY-MM-DD&timezone=Area/City`

Timeline item and plan serializers accept an optional `place` UUID. All endpoints reuse current trip visibility and reader/editor/owner permissions. Map data returns structured records and a separate `legacy_locations` fallback; dashboard values are derived from existing timeline/today/summary services.

## Clone and rollback evidence

The active V2 database was not touched until a disposable clone passed the full gate:

1. Cloned the isolated pre-migration database inside PostgreSQL.
2. Recorded 61 migrations, 4 users, 2 trips, 2 plans, 6 items, 2 legs, 1 membership, and 1 share link.
3. Applied both Phase 4 migrations; the migration count became 63, every original count stayed equal, and new tables contained zero rows.
4. Authenticated `globe`, `map-data`, `dashboard`, and legacy `timeline` requests all returned `200` against cloned records.
5. Reversed timeline `0007`, then trips `0002`; all original counts and the 61-migration state were restored.
6. Removed only the disposable database and temporary in-container dump.

After the gate passed, the same migrations were applied to the isolated V2 database. Its preserved counts match the clone evidence, its new tables are empty, and old/new authenticated API smoke requests return `200`.

Rollback order, if Phase 5 has not written new structured data:

```bash
python manage.py migrate timeline 0006 --noinput
python manage.py migrate trips 0001 --noinput
```

If structured data has been written, export the three new tables first. Reversing the migrations deletes only those new tables/nullable columns; it does not delete or restore legacy location fields. The durable Phase 0 dump remains the full pre-Phase-4 recovery source.

## Verification

- Django system check: passed.
- Migration drift: `No changes detected`.
- Focused trip/API suite: 11 passed.
- Full backend suite: 55 passed.
- Ruff on Phase 4 files: passed. Two documented pre-existing findings remain in untouched portions of `timeline/models.py`.
- Backend health: `200 {"status":"ok"}`.
- Frontend health proxy: `200 {"status":"ok"}`.
- Compose services: database, backend, and frontend healthy.

Phase 4 is complete. Real-data frontend integration belongs to Phase 5.
