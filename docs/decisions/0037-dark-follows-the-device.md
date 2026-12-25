# 0037 — The dark theme follows the device

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

Trips are looked at in planes, buses and hotel rooms at night. The dark colours
were defined and checked, and nothing used them.

## Decision

- Dark applies when the device is set to dark. There is no switch in Trippy.
- It is one media query over the tokens, for screens only, so no script decides
  it before the page shows, it changes with the phone at sunset, and what is
  printed stays black on white.
- The globe is the same map turned down. The Google map is asked to follow the
  device. The browser's own bar takes the darker blue.

## Alternatives

- A choice of light, dark or like the phone. It needs a script before the first
  paint and a place in the account. It can come later without undoing this.
- `light-dark()` in each token. Phones from before 2024 would lose every colour.

## Consequences

- `/design-system` shows one palette at a time. Change the device, or emulate it
  in the browser's tools, to see the other.
- A colour written outside `tokens.css` must be looked at in both.
