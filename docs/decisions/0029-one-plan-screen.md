# 0029 — Today and the trip are one plan screen

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

Kevin chose the "Now first" direction on 25 December 2026: the app opens on the
trip that matters, at the right moment. Until then a trip had two pages showing
the same list in two ways. Today had Next up, Tonight, Today and Tomorrow; the
trip page had Next up, a map, warnings and the whole plan. On a phone the plan
started a screen and a half down, and getting from one day to another meant
scrolling past all of them.

## Decision

- One screen, `TripPage`, is both. `/today` finds the trip that matters now
  (under way, else the next to start) and shows it. `/trips/[tripId]` shows the
  one asked for.
- From the top: which day it is and where, a row with every day of the trip,
  the next thing, one line with what is still to sort, then the days.
- The row of days stays on screen, follows the scroll, and goes to a day when
  pressed. While the trip is on, earlier days are folded and open when one is
  pressed.
- Every day of the trip is there, planned or not, with a way to add to it.
  Three or more empty days in a row share one line.
- Where you sleep closes each day, instead of an "Overnight" gap. A night with
  no stay says so once the trip has any stay.
- Free time is only drawn inside a day. Once you are in it, it shows what is
  left, and gaps that have passed are gone.
- Tight connections and missing details are counted in one line and listed in a
  sheet, each leading to where it is settled. Only what is still ahead counts.
- Days, times and "now" are read where they happen: an evening in Tokyo is on
  Tokyo's date while you plan it from Tirana.
- On a phone and a tablet the map opens in a sheet. Destinations and saved
  places come after the plan.

This replaces the page layouts in 0016 and 0020. What the dashboard endpoint
returns is unchanged; the page now only takes the town you are in from it.

## Alternatives

- Keeping Today as a short summary that links to the trip. Rejected with the
  direction itself: two places to look for one plan.
- Showing one day at a time under the row of days. Not taken: the evening before,
  what matters is on the next day, and scrolling there should just work.

## Consequences

- The next batches (item as a sheet, navigation) have one screen to change.
- Today's own list of places with coordinates is gone. Places open in maps from
  their row and from Saved places.
- `dashboard/` still returns tonight's stay and today's and tomorrow's items.
  No page reads those any more; the endpoint stays as it is for now.
