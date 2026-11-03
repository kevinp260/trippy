# 0004 — Places belong to the trip owner; the timeline is where they are made

- **Status:** Accepted
- **Date:** 2026-07-20

## Context

Maps, the globe, Memories and reuse need structured places. Bookings, though,
started out with free-text locations, URLs and coordinates. Making people save
places before they could add a booking would have meant a second workflow
nobody asked for.

## Decision

- `Place` belongs to the trip owner. `TripPlace` attaches it to a trip with
  its own label, category and order. `TripDestination` holds the broad stops
  shown on the route and the globe.
- Single-location plans point at one place. Travel legs and transfers point at
  an origin place and a destination place.
- Places are mostly created inline while editing a plan, from four sources: an
  existing place, Google autocomplete, a pasted map link, or manual entry.
  Confirmed places are attached to the trip automatically. Saving a place
  outside a plan is optional.
- Text-only locations stay valid and are never converted to places without the
  user's confirmation. Old data was not backfilled.
- Destinations are suggested from located endpoints. They are created only when
  the user confirms, so home airports and layovers don't become "visited".

## Alternatives

From the old log:
- Repurpose the existing text fields as places.
- A global provider cache shared across users.
- Make users save places first.
- Nest every place under a destination.

## Consequences

Account deletion has to move places along with a transferred trip (see
0011). Provider IDs deduplicate only within one owner's places.
