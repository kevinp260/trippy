# 0023 — One search across trips and the bookings inside them

- **Status:** Accepted
- **Date:** 2026-11-06

## Context

The top-bar search matched only trip titles, main locations and destinations,
filtering the globe response in the browser (issue #16, UX upgrade #23). A
booking reference ("W6K2QX"), a provider ("Renfe") or a place ("Prado") found
nothing. Below 860px the top bar is hidden, so phones had no global search
at all.

## Decision

- **One endpoint**, `GET /trips/search/?q=`
  (`apps/trips/services/search.py`). It searches every trip the user can open
  (`accessible_trips_queryset`: owner, editor or reader). It looks at:
  - plans: title (including the generated title stored on their moments),
    booking reference (plan and legs), provider (plan and legs), and place
    names, towns and addresses at every end
  - plan-less items stored before plans existed
  - the trips themselves: title, main location, destination labels
- **References match as typed.** Spaces and case are ignored ("w64421"
  finds "W6 4421").
- **Results are grouped by trip.** Each says which field matched, best first:
  reference, provider, title, place. A booking points at its first moment, so
  one tap opens its page.
- **Limits:** 2 characters minimum, 8 results per trip, 30 in all; the
  response says when it was cut.
- **Notes are not searched.** The per-trip timeline filter (`q`) still
  searches descriptions; the global search keeps to what identifies a
  booking.
- **The top bar and a phone sheet share one component** (`search.tsx`).
  Below 860px a search button in the header opens the same search over the
  page. Enter, or the highlighted row, opens the best match.
- **The Trips page box stays a filter** of that list, relabelled "Filter
  trips".

## Alternatives

Not recorded.

## Consequences

- Search reads only what the user can already open; nothing new is stored.
- Matching is `icontains` over a handful of joins, fine at personal scale. A
  larger dataset would want a full-text index.
