# 0017 — Dates and times follow the browser's locale; trip status is local

- **Status:** Accepted
- **Date:** 2026-11-03

## Context

Display formatters hard-coded the `"en"` locale, which Intl reads as American
English: a traveller in Europe saw "09:10 PM" and "Nov 3". Separately,
`tripStatus` compared trip dates with `toISOString()`, a UTC date, so for an
hour after midnight in Tirana a trip starting today still read as Upcoming. A
trip with a start date and no end date stayed Current forever.

## Decision

- Every on-screen date and time uses `DISPLAY_LOCALE` from `lib/formatters`,
  which is `undefined`: the browser's own locale and clock. A European browser
  shows 24-hour times.
- Helpers that parse Intl output or need a fixed shape keep an explicit locale:
  `zonedInputToUtc` and `utcToZonedInput` (`en-US`), date keys (`en-CA`), zone
  labels (`en`).
- `tripStatus` compares against the reader's local date (`localDateKey`). A
  trip with only a start date is Current on that day and Completed after it,
  which matches the backend's `?status=past` filter.

## Alternatives

Not recorded.

## Consequences

- Date order changes with the browser too ("3 Nov 2026" in en-GB).
- Pages render dates only after client-side data loads, so server and browser
  locales cannot disagree during hydration. A server-rendered date would need
  care.
