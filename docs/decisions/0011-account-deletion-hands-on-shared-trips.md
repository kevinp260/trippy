# 0011 — Account deletion hands shared trips to an editor

- **Status:** Accepted
- **Date:** 2026-09-07

## Context

People can delete their account. A trip someone else can edit is a shared
workspace, and deleting it with its owner would destroy other people's work.

## Decision

- A trip nobody else can edit is deleted with its content. Readers lose
  access.
- A trip another user can edit passes to the editor whose membership is
  oldest. Its content stays, including media uploaded by the departing user.
  Places follow the trip.
- Readers never inherit a trip and never prevent its deletion.
- Outside a shared trip, a user's personal media is deleted, not transferred.
- Deletion is scheduled (`ACCOUNT_DELETION_WINDOW_DAYS`) and needs
  re-authentication. It can be cancelled until it runs, and is carried out by
  `account_worker`. Stored files are removed too. A bare `User.delete()` is
  never used.
- An inheritor who ends up over quota keeps everything but cannot add more.

## Alternatives

Not recorded.

## Consequences

This only holds because Terms §7 states it as a condition of collaborating,
and Privacy Policy §10.1–10.2 describe it. If they stop saying so, the
behaviour must change with them. The full design is in
`docs/legal/ACCOUNT_DELETION_PLAN.md`.
