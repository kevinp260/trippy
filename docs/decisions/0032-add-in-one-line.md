# 0032 — Adding is one sheet, and starts with a line

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

Adding a dinner took a page of ten kinds, then a form with the first field
998 px down and 24 inputs before the button. Creating a trip asked for seven
things and still left the trip off the globe. Batch six of "Now first" (0029).

## Decision

- **Add is a sheet of the shell**, opened from the middle of the navigation, a
  day's +, a gap or an empty day (`?open=add`).
- **One line first.** "Dinner at Biarritz Sunday 21:00" is read by rules in the
  browser (`lib/read-plan.ts`): kind, places, day, hours, reference, flight
  number, cost. It shows what it understood, and one tap adds it. "Details"
  opens the form with the same values. No server, no model, no cost.
- **Short forms.** A kind asks for where, when, reference and ticket. The rest
  is one "More". Second legs and placing something without a time are there when
  asked for. The words are the kind's own.
- **A trip needs where and when.** The place gives its first destination on the
  globe, its time zone, its currency and its name. No backend change: the trip,
  its place, its destination and its time zone are four existing calls, and a
  trip whose place fails to save still opens.
- **A new plan's times are on the clock where it happens**: the zone of its
  place, else of the trip, and the plan now stores that zone. They used to be
  read on the clock of whoever typed them, so 19:00 in Tokyo, planned from
  Tirana, showed as 03:00 on arrival. Plans saved before keep reading as they
  did. Travel legs already worked this way.
- A new plan with a reference or a ticket is saved as booked.
- **Google is asked only when somebody asks it to.** The place field looks
  through the trip's own places first and offers "Look on Google Maps", because
  section 7 of the Privacy Policy says using Google is a choice. The suggestions
  use the same Places service as before, with our own list.

This replaces the type page and the form layout of 0021. Its rules on dates
without a time, tickets and gaps stay.

## Alternatives

- Sending the line to a language model. Better with a whole email, but it costs
  money per line, needs a connection and sends bookings to another company.
- Asking Google with every letter typed. One tap less, and it would need a new
  version of the Privacy Policy.

## Consequences

- The rules know English. Words in another language still work for the day,
  hours and reference, and the kind can be chosen.
- `npm test` runs the rules' tests with Node alone, without a new package.
- `timeline-plan-form.tsx` became `plan-form.tsx` (the fields) and
  `plan-values.ts` (reading and sending), so the line and the form save the same
  way.
