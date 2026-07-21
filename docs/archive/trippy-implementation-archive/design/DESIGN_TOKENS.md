# Design Tokens

These values are provisional starting points inferred from the references. Adapt them only through centralized tokens and record changes.

## Color roles

```css
:root {
  --color-bg: #f7f9fc;
  --color-surface: #ffffff;
  --color-surface-muted: #f1f5f9;
  --color-surface-glass: rgba(255, 255, 255, 0.72);

  --color-text-primary: #15294b;
  --color-text-secondary: #66758e;
  --color-text-inverse: #ffffff;
  --color-border: #dbe3ed;

  --color-primary: #0788b7;
  --color-primary-hover: #086f9c;
  --color-primary-soft: #e6f5fa;

  --color-info: #1678d2;
  --color-success: #1b907b;
  --color-warning: #d97820;
  --color-danger: #b94747;
}
```

Use semantic roles in components. Do not reference raw hex values throughout pages.

## Spacing scale

Use only the approved scale unless a documented component constraint requires another value:

```text
4, 8, 12, 16, 24, 32, 48, 64 px
```

## Radius

```text
8px   controls, standard cards, and map containers
50%   semantic icon circles and avatars
999px pills/avatars
```

## Typography

Use Inter/system sans for controls, metadata, and body copy. Use Georgia/Times as the dependency-free editorial display stack for dashboard, trip, and timeline headings that correspond to the references.

```text
12px caption
14px secondary UI
16px body/control
20px card heading
28–32px page heading
40–48px hero heading
```

Define line height and weight tokens. Avoid more than four routinely used font weights.

## Elevation

Use no more than two shadow levels:

- Standard card.
- Floating/map overlay.

Borders should do most structural work; shadows remain subtle.

## Layout

- Use a consistent content max-width where applicable.
- Maps may break out to larger regions.
- Sidebar width, header height, and page gutters must be tokens.
- Avoid arbitrary one-off margins and widths.

## Iconography

Choose one existing icon set or one lightweight consistent library. Do not mix icon styles.

## Phase 1 coded decisions — 2026-07-16

The development catalog at `/v2/design-system` resolves the provisional values as follows:

- Font: existing Inter/system sans stack.
- Page background: `#f4f7f8`; surface: `#ffffff`; primary text: `#132d3a`; muted text: `#60727b`.
- Primary action: `#087f86`; primary active: `#066b71`; primary soft: `#dff1f1`.
- Standard card/control radius: 8px; nested card composition is avoided.
- Spacing uses the documented 4/8/12/16/24/32/48/64 scale.
- One subtle card shadow and no decorative gradients.
- Lucide remains the single icon library.
- Responsive anchors: 1440x1024, 1024x768, and 390x844.
- Detailed results and screenshots: `generated/PHASE_01_DESIGN_SYSTEM_ACCEPTANCE.md`.

## Reference-alignment refinement — 2026-07-17

Reference 01 and 02 comparison moved the integrated V2 surfaces from the initial teal/charcoal prototype toward navy editorial headings and a clearer sky-blue action role. Semantic travel categories now use one shared presentation map: flight blue, transfer teal, rail orange, stay violet, event/activity pink, food coral, and bus green. These colours identify domain types; status badges continue to use the separate status roles.

`V2TravelIcon`, `V2PlaceIcon`, and `V2MetricCard` own this presentation. Pages do not select local icon colours. The component library renders the complete travel/place icon set for review.

Dashboard map overlays share one glass token group: a `0.70` translucent surface for compact metrics, a `0.80` surface for content-bearing overlays, a high-key white border, one restrained map-overlay shadow, and `blur(16px) saturate(1.16)`. The selected trip, metric cards, and compact trip library consume these roles so the live globe colour can influence each surface without reducing legibility.
