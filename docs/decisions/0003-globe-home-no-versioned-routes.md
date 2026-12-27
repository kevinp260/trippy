# 0003 — Globe is home; one route tree

- **Status:** Accepted; the home moved to Now, see 0031
- **Date:** 2026-07-21

## Context

The UI upgrade was built in parallel under `/v2/...` and kept the old pages
for rollback. That left two dashboards (Dashboard and Globe) showing the same
thing, old pages reachable from normal navigation, and route changes that
looked frozen while chunks loaded.

## Decision

- The upgraded pages became the primary routes, and the `/v2` tree was
  removed.
- `/globe` is the authenticated home. `/dashboard` only redirects to it.
- Do not add versioned route trees again. Change the primary routes in place.
- `/design-system` is the component catalog and exists in development only.

## Alternatives

From the old log:
- Keep V2 preview-only and link users between legacy and V2 pages.
- Keep Dashboard and Globe as separate pages.
- Remove every legacy route outright.

## Consequences

There is one navigation surface. A redesign of a page happens on its real
route, behind review, not on a parallel copy.
