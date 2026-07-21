# Design Tokens

These values are provisional starting points inferred from the references. Adapt them only through centralized tokens and record changes.

## Color roles

```css
:root {
  --color-bg: #f5f7f8;
  --color-surface: #ffffff;
  --color-surface-muted: #edf2f4;
  --color-surface-glass: rgba(255, 255, 255, 0.72);

  --color-text-primary: #112a36;
  --color-text-secondary: #687a84;
  --color-text-inverse: #ffffff;
  --color-border: #dfe7ea;

  --color-primary: #087f86;
  --color-primary-hover: #066b71;
  --color-primary-soft: #dff1f1;

  --color-info: #3974df;
  --color-success: #34866b;
  --color-warning: #d68a24;
  --color-danger: #c55050;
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
10px  controls/inputs
16px  standard cards
24px  hero/map containers
999px pills/avatars
```

## Typography

Use the existing project font if it already matches the references and performs well. Otherwise start with a single modern sans-serif such as Geist or Inter.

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
