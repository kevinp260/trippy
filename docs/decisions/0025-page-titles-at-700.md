# 0025 — Page titles are set at weight 700

- **Status:** Accepted
- **Date:** 2026-11-06

## Context

Kevin preferred the titles on the UX 7 review page to the app's (issue #31).
Both use Fraunces. Most of the difference he saw came from the app screenshots
on that page: they were taken from a build that could not load Google Fonts, so
they showed a fallback serif. With the real fonts, what remained was weight:
the review page set its main title at 700, the app at 600.

Fraunces' optical-size axis was also tried. The weight-only Fraunces the app
loads is its size-14 cut; loading the axis makes titles only 2–3% narrower,
for about 54 KB more font data, so it was not adopted.

## Decision

- Page titles of 30px and up are Fraunces at **700**: the landing headline, the
  sign-in title, the legal page title, the page heading (Today, Trips, an item),
  the globe hero and the trip title.
- Section headings, the wordmark and the metric card figures stay at 600, so
  titles stand clearly above them.
- Inter, sizes, spacing and line heights are unchanged.

## Alternatives

- 650 for titles, with the optical-size axis on: tried, and judged too close to
  the existing 600 to be worth the extra font data.

## Consequences

- Titles are firmer and closer to the review page. Nothing moves: the same
  words wrap in the same places at 390px and desktop.
- Screenshots of the app taken in an environment without Google Fonts do not
  show its real typography. Builds there need the real font files (for example
  from Fontsource, through `NEXT_FONT_GOOGLE_MOCKED_RESPONSES`).
