# 0022 — The item page leads with one "At a glance" card

- **Status:** Accepted; the page is now a sheet, see 0030
- **Date:** 2026-11-06

## Context

The item page repeated itself (issue #15, UX upgrade #23):

- Times appeared in Quick access, in a timing card and, for a flight, under
  Travel legs. The arrival was only in that last place, below the fold.
- Cost was shown in the booking card and again in Item metadata.
- An "Open quickly" side card repeated Quick access's buttons.
- A subtitle explained the data model ("One booking plan can generate several
  useful timeline moments").

## Decision

- **One "At a glance" card first** (`components/trippy/at-a-glance.tsx`):
  - Booking and payment state and missing details, as cues.
  - Every leg of a trip as departure → arrival with its length. A stay as
    check-in → check-out with its windows. Anything else as be there /
    starts / ends.
  - Each time in its own zone. A travel moment uses the zone of its end's
    place; anything else falls back to the plan's zone, then the trip's.
  - The place or the two ends, with the address.
  - The booking reference, large, with Copy.
  - Ticket, Map, Directions and Remind me (which jumps to the reminder
    section).
- **The card does not repeat the title.** The page heading is the generated
  title, so the card opens with the type and its state.
- **The booking card keeps the rest:** provider, cost, payment and notes.
  It is only shown when one of them is set.
- **Removed or moved:**
  - Quick access, the timing card and the Travel legs card were replaced by
    the glance card.
  - "Open quickly" and the subtitle are gone.
  - Item metadata's cost is gone; last updated moved into Details.
- **Details, collapsed at the bottom** (`DetailDisclosure`): last updated,
  generated moments with Mark done, time zone, manual order, placement,
  coordinates and map URL.

## Alternatives

Not recorded.

## Consequences

- A flight, a stay and an event fit their key facts on the first phone
  screen.
- A per-leg map link that the Travel legs card showed is now reached through
  the card's Map action, which opens the plan's or the moment's map.
- Items without a plan (stored before plans existed) use the same card.
