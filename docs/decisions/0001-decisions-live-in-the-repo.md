# 0001 — Decisions live in the repo

- **Status:** Accepted
- **Date:** 2026-11-03

## Context

Decisions were spread across a 335-line implementation log in `docs/archive/`,
numbered planning docs that had drifted from the code, commit messages and old
chats. A new session had no single place to learn why the app is the way it is.

## Decision

- `AGENTS.md` is the entry point. It is kept short and has a **Current state**
  section that is updated with every change.
- Each choice someone might later question gets a record in `docs/decisions/`,
  numbered, one file per decision. A record that changes an earlier one
  supersedes it rather than editing it.
- `docs/ARCHITECTURE.md` describes the app by area. Reference material
  (API, design, operations, legal, mobile) is read only when a task needs it.
- The V2 implementation archive, the phase plans and the agent start prompts are
  removed. Git history keeps them.

## Alternatives

Not recorded.

## Consequences

Every PR updates `AGENTS.md` Current state and `docs/ARCHITECTURE.md` when
what they describe changes, and adds a record here when it makes a decision.
Records 0002–0014 were written afterwards, from the archived log, the docs and
the commits.
