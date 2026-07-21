# Visual Acceptance Process

## Source of truth

Initially, use the four concept images for hierarchy, tone, component families, and layout direction. They are not exact golden files because their sample content and dimensions contain inconsistencies.

## Process

For each screen:

1. Seed deterministic data resembling the screen requirements.
2. Render at desktop, tablet, and mobile anchor sizes.
3. Wait for fonts and stable application state.
4. Capture screenshots with Playwright.
5. Compare manually against the relevant concept reference.
6. Correct token/component-level issues before page-level patches.
7. Verify loading, empty, error, and permission states.
8. Obtain approval.
9. Store the approved coded screenshot as the visual regression baseline.

## Acceptance criteria

- Clear correspondence to reference hierarchy and style.
- Consistent tokens/components across pages.
- No arbitrary CSS copied per screen.
- No overflow or clipped primary actions.
- Map failure does not break layout.
- Responsive layout preserves priority.
- Visual regression differences are intentional and reviewed.

## Required report

For each completed screen, add a record using `templates/SCREEN_ACCEPTANCE.template.md` with routes, data fixture, screenshots, known differences, accessibility notes, and approval status.
