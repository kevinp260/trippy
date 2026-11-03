# 0013 — Retention periods are enforced by config in this repo

- **Status:** Accepted
- **Date:** 2026-09-08

## Context

The Privacy Policy states how long logs, backups and deleted files are kept.
Those promises had to be true, and enforced by something other than
intention.

## Decision

- Logs are kept for 30 days (`config/logrotate/`).
- Database backups are kept for 14 days. They are pruned strictly by age, even
  after a failed dump, and deleted by version ID
  (`config/backup/pg-backup.sh`). Backups are copied to the media bucket under
  `backups/`.
- The media bucket keeps object versions so that a leaked key or a mistaken
  mass delete can be undone. Non-current versions expire after 14 days
  (`config/s3/`).

## Alternatives

Not recorded.

## Consequences

Changing any of these numbers changes Privacy Policy section 12 in the same
PR, with its version bumped. Because the object-storage provider holds a copy
of the database, section 6.2 says so. Moving backups elsewhere changes that
sentence. Details are in `docs/operations/security-and-storage.md`.
