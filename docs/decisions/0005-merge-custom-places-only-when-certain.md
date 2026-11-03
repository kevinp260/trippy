# 0005 — Merge custom places only when certain

- **Status:** Accepted
- **Date:** 2026-07-17

## Context

Using the same custom airport for a departure, an arrival and a transfer
created a new saved place each time, because only places from Google had an
identity rule.

## Decision

- Places from a provider keep their provider ID as their identity.
- A custom place is reused only on an exact match within the same owner: the
  normalised name plus coordinates, or, when there are no coordinates, the
  normalised name plus address or locality.
- A one-off migration (`trips.0004`) merged existing duplicates that matched on
  exact location. It redirected every reference to the merged place.

## Alternatives

From the old log:
- Collapse duplicates in the frontend only.
- Merge any places with the same name.
- Add a new stored fingerprint.

Merging by name was rejected because "Central Station" is not one place.

## Consequences

Places at materially different coordinates stay separate. The merge
migration cannot be reversed meaningfully. Undoing it means restoring from the
backup taken before it.
