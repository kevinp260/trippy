# 0028 — One component library, and the old one is gone

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

The UI review of December 2026 ended in a clickable mock-up. Kevin liked its
parts as much as its layout and asked for them to replace the existing ones
outright: "please make sure to use that instead of the existing one, not some
gibberish in between. The old components can be replaced freely."

What existed was three layers grown at different times: `globals.css` (3,700
lines, with a palette older than the brand), `ui.module.css` and
`styles.module.css` (7,500 lines). The colour tokens were defined twice, small
text went down to 9px, the blue under white text measured 4.0:1, and each page
drew its own rows, chips and dialogs.

## Decision

- There is one library, `services/frontend/components/kit/`, imported from its
  `index.ts`. Every screen is built from it, and page stylesheets only place
  its parts. `/design-system` shows all of it on the light and the dark ground.
- Every token is defined once, on `:root` in `kit/tokens.css`. The dark values
  sit beside them under `[data-theme="dark"]`, still not switched on.
- The look is the mock-up's: a white page without boxes around things, filled
  controls, 12 to 26px corners, 16px text and 44px targets, and orange for
  "here" and "next" only.
- Warning stopped being a colour. What was orange because it needed care
  (unpaid, a tight connection) is now danger; everything else is neutral.
- One dialog, `Sheet`: from the bottom on a phone, where it can be dragged
  away, and from the side on a wide screen. Only a confirmation stays centred.
- The old components, their stylesheets and the unused files around them were
  deleted in the same change, so no screen can mix the two.

This replaces the look described in 0019 (its vocabulary of cues stays) and the
floating tab bar. It is a change of parts, not of flows: what each screen holds
and where it leads follows in later batches.

## Alternatives

- Restyling the old components in place. Rejected: the class names, the two
  palettes and the page-local copies would have stayed.
- Moving one screen at a time over several releases. Rejected by Kevin: no mix
  of the two.
- A ready-made library. Not considered separately; react-aria-components
  already gives the behaviour (focus, keyboard, dismissal) and stays.

## Consequences

- One large pull request that touches every screen, for about 9,600 fewer
  lines of CSS.
- A new state or part is added to the kit and to `/design-system` first, then
  used.
- Dark can be switched on without touching the screens. What still has colours
  of its own is listed in `docs/DESIGN.md`.
