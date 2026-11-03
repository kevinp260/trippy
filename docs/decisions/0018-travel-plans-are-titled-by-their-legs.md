# 0018 — A travel plan is titled by its legs

- **Status:** Accepted
- **Date:** 2026-11-03

## Context

A flight, train or bus plan keeps its endpoints on its legs, not on the plan.
`TimelinePlan.generated_title` only read the plan's own endpoints, so the item
page of a booked Tirana to Valencia flight was titled "Flight" while its
departure on the timeline read "Tirana to Valencia flight".

## Decision

- When a travel plan has no endpoints of its own, its title reads from the
  first leg's origin to the last leg's destination: "Tirana to Valencia
  flight".
- A plan that ends where it began is titled as a return, turning at the first
  leg's destination: "Tirana to Madrid return flight", not "Tirana to Tirana".
- Querysets that serialise a plan title prefetch its legs and their places
  (`PLAN_LEG_LOADING`).

## Alternatives

Not recorded.

## Consequences

- The plan title changes wherever a plan is shown: the item page, the plan
  API, and `plan_title` on each timeline item. Calendar export, print and
  reminders use the items' own titles and do not change.
- A newly created occurrence takes the plan title as its starting `title`, and
  it is the last fallback when an occurrence cannot name itself.
- A title the user set (`title_override`) still wins.
