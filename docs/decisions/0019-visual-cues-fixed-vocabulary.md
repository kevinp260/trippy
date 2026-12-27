# 0019 — More visual cues, within a fixed vocabulary

- **Status:** Accepted; how the cues look is superseded by 0028
- **Date:** 2026-11-06

## Context

On 3 Nov 2026 Kevin decided the app should use more visual cues, colour and
hints to guide people, without overdoing it (issue #12, UX upgrade #23). Each
page coloured things its own way: item type tints were raw hex values in one
stylesheet, gap colours in another, and badges used status colours that
measure under AA as small text. The later UX issues would each have added
more.

## Decision

- The cues are defined once, in `docs/DESIGN.md` ("Cues"), for five things:
  item type, time (past, now, next, countdown), gaps, booking and payment
  state, and missing details.
- They are built once, in `components/trippy/cues.tsx`, and pages use those
  components. `/design-system` shows every cue.
- Restraint rules: semantic tokens only, colour never the only signal, at most
  one accent per card (the most urgent state keeps its colour, the rest go
  quiet), type tints only on the icon tile, no colour outside the token set.
- Item type tints became tokens (`--trippy-tint-*`). Orange, pink and coral
  were darkened just enough to clear 3:1 on their tile.
- Small text on a status fill uses new `-text` tokens (info, success, danger;
  warning already had one), so badges and cue chips reach 4.5:1.
- A dark value exists for every token (`.themeDark`), previewed on the catalog
  only. Kevin chose this over "light only, dark later" and over turning dark
  mode on in this change.

## Alternatives

Considered when choosing how to treat dark mode (Kevin, 6 Nov 2026):

- Light only now, with dark as its own later issue.
- Turning dark mode on across the app in the same change.

Otherwise not recorded.

## Consequences

- Existing pages keep their current styling until their UX issue adopts the
  cues (#13 to #21). Until then a page and the catalog can differ.
- Badge text and three icon tints are slightly darker everywhere.
- Switching the app to dark is still to do: rules that hard-code `white` or an
  `rgba(...)` need tokens first.
- Train and reminder share the orange tint; to settle in UX 4 (#14).
