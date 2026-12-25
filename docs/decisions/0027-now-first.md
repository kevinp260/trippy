# 0027 — Now first: Trippy opens on the trip that matters

- **Status:** Accepted, built in batches (`docs/ui-review/direction.md`)
- **Date:** 2026-12-25

## Context

A review of every screen (`docs/ui-review/`) found the app sorted by kind of
page (globe, trips, today, memories) while a traveller thinks in moments: what
do I still need, what is next, what was it like. Today and the trip page showed
the same list in two designs, and the phone home did not say what was next.

Kevin was shown a mock-up of two directions, and chose Now first over Globe
first on 25 December 2026.

## Decision

- **The app opens on the trip that matters now:** the one under way, else the
  next one, else the last one.
- **Today and the trip page become one screen.** It opens at today, with Next
  up on top. Before the trip it leads with what is still to sort, after it with
  the photos.
- **Phone bar:** Now, Trips, Add, Memories, Find. Add is an action from
  anywhere. The account is a picture in the corner.
- **The globe leads the Trips page.** It is no longer the first screen.
- **Items, Add, trip settings, people and account are sheets** over the page,
  or beside the plan where there is room.
- **Tablet** gets a rail of icons with words. **Desktop** gets the rail, the
  plan and a map beside it.
- **Orange marks where you are and what is next, and nothing else.**
- It is built on the existing routes, one batch at a time, with no parallel
  tree (0003 still holds on that).

## Alternatives

- **Globe first:** the globe fills every screen and you zoom from world to trip
  to day. It stands out more, but half a phone is map, it needs a connection,
  and it takes a new map layer.
- **Repair the current layout page by page** (issues #19 to #21): keeps two
  versions of the same list.

## Consequences

- When the navigation batch lands, this replaces the "globe is home" part of
  0003 and the page order in 0020. Until then the app works as they describe.
- The smaller choices in `direction.md` (reading typed text in Add, the dark
  theme, invite rights, the photo size question) are not decided here. Each is
  settled with Kevin before its batch.
