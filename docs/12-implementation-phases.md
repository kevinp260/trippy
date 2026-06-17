# 12 — Implementation Phases

This file is the product roadmap.
The `tasks/phase-*.md` files are execution briefs for the current implementation run, so they may split or reorder roadmap work when that is safer for delivery.

## Phase 1 — Repository and Docker baseline

Deliver:

- Backend Django skeleton.
- Frontend Next.js skeleton.
- PostgreSQL container.
- Dev Compose file working.
- Staging/prod Compose templates present.
- Environment files present as templates.
- Health endpoints.

## Phase 2 — Backend MVP

Deliver:

- Auth.
- Trip model/API.
- Timeline item model/API.
- Attachment model/API.
- Link model/API.
- Checklist model/API.
- Timeline sorting/gap calculation.
- Basic tests.

## Phase 3 — Frontend MVP

Deliver:

- Login/register.
- Trip list.
- Trip creation/edit.
- Timeline page.
- Timeline item creation/edit/detail.
- File upload UI.
- Link/map/ticket quick actions.
- Gap rendering.
- Responsive layout.

## Phase 4 — Collaboration and practical travel features

Deliver:

- Summary endpoint.
- Missing info warnings.
- Share links with reader/editor roles.
- Print itinerary page.
- Calendar export.
- Timeline search/filter.
- Manual ordering with drag-and-drop support.
- Today mode.

## Phase 5 — Deployment hardening

Deliver:

- Staging deployment.
- Production deployment.
- Nginx setup.
- HTTPS.
- Backup docs.
- Security settings.
- CI checks.

## Phase 6 — Mobile readiness

Deliver:

- API versioning confirmed.
- Stable response schemas.
- Auth flow reviewed for mobile.
- Offline-read planning.
