# 0020 — Trip mode: the next thing you need, first

- **Status:** Accepted; the page layout is superseded by 0029
- **Date:** 2026-11-06

## Context

During a trip, the phone's first screen should be the next thing you need
(issue #13, UX upgrade #23). Before this, Today opened with a half-screen map
and provider labels, said "Today in Tirana International Airport" in the
middle of a stay in Valencia, and repeated Next up in an "Important later"
card. On a phone the trip page opened on its map, and the globe gave no sign
that a trip was under way.

## Decision

- **Today, top to bottom:**
  1. Next up: time, countdown, place, the booking reference in large type,
     Ticket, Map and Directions.
  2. Tonight: the stay and its check-out.
  3. Today: the day's moments with the time cues.
  4. Tomorrow: its first two moments, plus any later one with a missing
     detail or a tight connection.
  5. Today's places: the map, then the list.
- **Next up can be tomorrow.** It is the next moment from now wherever it
  falls (`next_item` on the dashboard), so an evening with nothing left still
  says what comes next.
- **The Alerts panel became cues on the rows.** Missing details are named
  hints on the moment they belong to, and a tight connection is a gap cue
  between the two moments. A tight gap already behind you is not shown.
  Before a trip, "Still missing" keeps the whole trip's list.
- **"Important later" is gone.** It repeated Next up.
- **Map details.** "Provider off" and each place's "Advanced map/data
  details" moved into one "Map details" toggle under Today's place list.
- **The heading names where you are.** `find_current_city` takes the
  latest arrival, transfer or placed moment up to now and skips departures,
  falling back to tonight's stay. The weather location (the trip's first
  located place) is no longer used for it.
- **Trip page, phone, during the trip:**
  - The Next up card comes first, and the guide strip's "Next" hides on a
    phone because it would say the same thing.
  - The map folds to a "Show map" strip.
  - Days before today fold behind "Show N earlier days". The issue asked for
    the timeline "scrolled to today". Scrolling the page would push Next up
    off the first screen, which the issue also requires to stay visible, so
    earlier days fold instead.
- **Globe, phone, during the trip:** a slim bar over the bottom of the globe
  ("In Valencia · Next: Flamenco show 20:40") opens Today. The globe is
  unchanged; the imagery credit is lifted clear of the bar.
- **Weather badge.** It is neutral rather than green, so Next up is the
  page's one accent (0019).

## Alternatives

Not recorded, apart from the scroll-versus-fold choice above.

## Consequences

- The dashboard response gains `current_city`, `next_item` and
  `tomorrow_items` (additive; see `docs/API.md`).
- Desktop Today uses two columns: the plan on the left, places on the right.
  The desktop trip page and globe are unchanged.
- The trip page's guide strip still counts missing details ("4 missing
  details"); naming them is for UX 9 (#19).
