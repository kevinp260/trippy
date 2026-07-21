# Responsive, Motion, and Accessibility Rules

## Required viewports for verification

- Desktop: 1440 × 1024.
- Tablet: 1024 × 768.
- Mobile: 390 × 844.

These are test anchors, not the only supported widths.

## Responsive principles

- Preserve information priority, not desktop geometry.
- Sidebar becomes mobile navigation/drawer.
- Globe remains available but may use a shorter hero and reduced detail.
- Timeline remains chronologically readable.
- Map and place list may become tabs or stacked sections.
- Primary ticket/map actions remain reachable without horizontal scrolling.
- Media gallery adapts without tiny thumbnails.

## Motion

- Motion communicates spatial transition, selection, and state change.
- Avoid decorative continuous animation.
- Use shared duration/easing tokens.
- Respect `prefers-reduced-motion`.
- Globe-to-map transition must have a reduced-motion fallback.

## Accessibility

- Meet WCAG AA contrast for functional text and controls.
- Visible keyboard focus.
- Logical headings and landmarks.
- Accessible names for icon-only actions.
- Do not encode status only by color.
- Maps require an equivalent list/text representation.
- Timelines must be navigable and understandable without visual connector lines.
- Autocomplete must follow accessible combobox/listbox patterns.
- Media requires meaningful alt text workflow and captions where appropriate.
