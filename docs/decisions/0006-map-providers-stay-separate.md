# 0006 — Map providers stay separate and optional

- **Status:** Accepted
- **Date:** 2026-07-16

## Context

The globe and the trip maps come from different providers: MapLibre for the
globe, Google for the trip maps. Google costs money and needs a restricted key,
and development machines may not have one.

## Decision

- MapLibre (globe) and Google (trip maps, Places autocomplete) are separate
  adapters in `components/trippy/maps/`. Each is loaded only where it is used,
  and one is unmounted before the other mounts.
- Provider keys, map IDs and style URLs come from env vars.
- Without Google, places still work: `places/verify-url` reads coordinates and
  names from Google, Apple and OpenStreetMap links locally, with no network
  call, so there is no request forgery risk. The user confirms the result
  before saving. Short links must be expanded by the user.

## Alternatives

From the old log:
- One shared map component.
- Mount both providers and hide one.
- Require Google Places for any location.
- Follow redirect URLs on the server.

## Consequences

Every map surface needs a fallback for when its provider fails, and the app
must stay useful without maps. Google attribution and terms references must
stay (see `docs/legal/README.md`).
