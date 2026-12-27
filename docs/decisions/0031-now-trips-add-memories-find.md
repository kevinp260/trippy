# 0031 — Now, Trips, Add, Memories, Find

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

The second half of "Now first" (0029): the app opens on the trip that matters
now. The globe was the home and took the most reachable spot on a phone, while
adding a plan took four taps before the first field. Search and the page's
actions sat in a bar at the top of a phone, away from the thumb.

## Decision

- Four places and one action: **Now** (`/today`), **Trips** (`/trips`), **Add**
  in the middle, **Memories**, **Find** (`/find`). A bar along the bottom of a
  phone, a rail on anything wider, where Add comes first.
- The app, the installed app and signing in open on Now. The manifest keeps its
  old `id`, so an installed app stays the same app.
- The globe leads Trips. `/globe` and `/dashboard` only redirect. The trips are
  grouped: now and next, without dates, then by year. The filter by name and
  status is gone, because Find looks through trips by name.
- A trip opens with a deep band: its name, where it stands, who is on it, and
  the days with the cities they are spent in. The days stay on screen. The
  phone's top bar is gone everywhere.
- What a trip has besides its plan is one sheet behind the dots: name and
  dates, people, places, memories, calendar, print.
- Above 1080 px the map stands beside the plan and shows the day you are
  reading, joined in order. A pin opens its item. Below that a Map button lays
  the same map over the plan, under the days. (It stands at the end of the days
  since 0042.)
- The account is a face in the corner on a phone, and at the foot of the rail.

This replaces the home in 0003 and the navigation in 0020 and 0028.

## Alternatives

- The globe as a tab of its own. Six places are too many for a thumb, and the
  globe answers the same question as the list of trips: where have I been.
- A map for the whole trip only. With a flight in it, everything else is one
  dot.

## Consequences

- The city of a day is worked out in the browser: where you sleep, else where
  you arrive, else where you were the day before (`dayCities`).
- One Google map is made per visit and moved, instead of one per change.
- Add still leads to the full form for a kind. The short forms are next.
