# 0015 — Pull requests go into main

- **Status:** Accepted
- **Date:** 2026-11-03

## Context

Trippy is in active development and personal use, with only a `main` branch.
Kevin's other apps work through a staging branch.

## Decision

- For now, each change is a branch off `main` and one pull request into
  `main`.
- Kevin reviews, merges and deploys. Claude never merges or pushes to `main`.
- Breakage is tolerable at this stage. Losing major data is not: the data
  safety rules in `AGENTS.md` still apply in full.

## Alternatives

A staging branch as in the other apps, deferred until Trippy has users beyond personal use.

## Consequences

When there are other users, add a staging branch and record a decision that
supersedes this one.
