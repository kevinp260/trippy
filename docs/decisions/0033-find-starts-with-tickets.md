# 0033 — Find starts with the coming tickets

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

Search opened empty, and without a connection it found nothing. What people
look for in a hurry is a ticket or a reference, often at a gate with no signal.

## Decision

- Before a letter is typed, Find lists what is coming and has a ticket or a
  reference, for the trip that is on and the next one. The ticket opens with one
  tap, or the reference is copied.
- The list is made in the browser from the two trips the device already keeps
  (0024), so it is the same offline. Without the server, the words typed are
  matched against that list and the page says so.
- Search results have the same quick button.

## Alternatives

- An endpoint for coming tickets. It would cover every trip, but it would be one
  more thing to keep offline, and a trip after the next one is not urgent.

## Consequences

- No backend change and nothing new is stored on the device.
- A booking stays on the list for an hour after it ends.
