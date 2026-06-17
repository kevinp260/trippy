# 09 — UI Brandbook

Working brand name: **Tripline**

## Brand direction

Tripline should feel:

- Organized
- Calm
- Practical
- Lightweight
- Travel-aware without being decorative

Avoid making the UI look like a travel blog, airline website, or booking marketplace. It should feel like a clean personal control panel for a trip.

## Visual principle

The UI should make three things obvious:

1. What is next.
2. Where the ticket/map is.
3. How much time exists between items.

## Color palette

Keep the color system small.

### Core colors

```txt
Background:        #F8FAFC
Surface:           #FFFFFF
Surface Muted:     #F1F5F9
Text Primary:      #0F172A
Text Secondary:    #64748B
Border:            #E2E8F0
Primary:           #2563EB
Primary Soft:      #DBEAFE
Accent:            #0F766E
Accent Soft:       #CCFBF1
Warning:           #D97706
Warning Soft:      #FEF3C7
Danger:            #DC2626
Danger Soft:       #FEE2E2
Success:           #16A34A
Success Soft:      #DCFCE7
```

### Usage rules

- Use `Primary` for main actions and active states.
- Use `Accent` for travel/timeline visual cues.
- Use `Warning` for tight gaps or missing important information.
- Use `Danger` only for destructive actions or cancelled items.
- Use `Success` for completed/done states.
- Do not add random new colors per item type.

## Typography

Use one clean sans-serif family.

Recommended:

```txt
Inter, system-ui, sans-serif
```

Type scale:

```txt
Page title:       28–32px, 700
Section title:    20–24px, 650
Card title:       16–18px, 650
Body:             14–16px, 400
Small/meta:       12–13px, 400/500
```

## Layout

- Max content width: 1100–1200px.
- Timeline content width: 760–900px.
- Use cards with clear spacing.
- Avoid too many panels on one screen.
- Prefer one strong primary action per screen.

## Component style

### Cards

```txt
Background: white
Border: 1px solid Border
Radius: 16px
Shadow: very subtle or none
Padding: 16–20px
```

### Buttons

Button types:

- Primary
- Secondary
- Ghost
- Danger

Shared sizing:

```txt
Min height: 44px
Horizontal padding: 14–16px
Radius: 12–14px
```

Avoid many button variants.

### Inputs

Text inputs, selects, date/time fields, and search controls should align visually with buttons.

```txt
Min height: 44px
Horizontal padding: 14px
Radius: 14px
```

Avoid oversized vertical padding. Inputs should feel compact, calm, and consistent with secondary buttons.

### Badges

Use badges for:

- Item type
- Status
- Gap label
- Missing info warning

Do not overuse badges. Maximum 2–3 per card.

## Timeline card hierarchy

Primary:

- Time / be-there-at
- Title
- Main quick actions: Ticket, Map

Secondary:

- Provider
- Location
- Reference code
- Status

Tertiary:

- Notes preview
- Cost
- Checklist count

## Timeline gap component

Between cards, show a calm separator:

```txt
5h free time before concert
```

Use warning style only for tight gaps:

```txt
45m gap — tight
```

## Empty states

Every empty state should include:

- Short title
- One-sentence explanation
- One action button

Example:

```txt
No timeline items yet
Start by adding your first flight, train, hotel, or event.
[Add timeline item]
```

## Icon style

Use one icon set only, such as Lucide icons.

Recommended icons:

- Plane
- Train
- Hotel
- Ticket
- MapPin
- Clock
- Calendar
- FileText
- Link
- CheckCircle
- AlertTriangle

## Item type visual treatment

Do not assign every item type a different strong color. Use one neutral card style and small type badges/icons.

Preferred:

```txt
Flight: icon only
Train: icon only
Hotel: icon only
Concert/Event: icon only
Custom: generic marker
```

## Motion

Use minimal motion:

- Button hover.
- Card focus.
- Accordion open/close if needed.

Avoid animated timelines, parallax, or decorative effects in the MVP.

## Accessibility

- All actions must be keyboard accessible.
- Color must not be the only meaning indicator.
- Use clear focus states.
- Maintain strong contrast.
- Buttons must have visible labels or accessible labels.
