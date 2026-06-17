# Phase 04 — Docker and Deployment

## Goal

Harden staging and production deployment files.

## Deliverables

- Confirm staging Compose works.
- Confirm production Compose works.
- Confirm host-bound ports.
- Confirm Nginx reverse proxy configs.
- Add deployment README.
- Add backup notes.

## Rules

- Only Nginx runs directly on host.
- Do not expose PostgreSQL publicly.
- Staging/prod must run with `DEBUG=False`.
- Use HTTPS.
- Use real secrets only on server, not in repo.
