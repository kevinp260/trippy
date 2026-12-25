# Trippy design

Product display name: **Trippy**.

## Brand Direction

Trippy is a personal trip manager and memory companion. It helps travelers retrieve tickets, places, timing, map links, media, booking references, and the next practical action. It is not a discovery marketplace, booking engine, airline site, or travel blog.

Trippy should feel:

- Calm
- Organized
- Spatial
- Trustworthy
- Personal
- Lightweight despite rich data
- Helpful without being intrusive

## Brand Mark

The Trippy mark is a route shaped like a **T**, ending at an orange destination waypoint. Use the cyan light mark on light surfaces and the navy/aqua dark mark on dark surfaces. Keep the product name as live text beside the mark in application chrome.

- Use `trippy-mark-light.svg` and `trippy-mark-dark.svg` in explicit themes.
- Use the adaptive `trippy-mark.svg` for browser icons and general-purpose PWA metadata.
- Use `trippy-maskable.svg` or its PNG derivatives where an operating system applies its own icon mask.

## Product Navigation

The authenticated home is **Globe** at `/globe`. The route list lives in
`docs/ARCHITECTURE.md`.

## Visual Principles

1. The globe, map, trip, or next action is the page’s visual focus.
2. Primary information receives high contrast and space.
3. Secondary metadata is quieter and compact.
4. Use one dominant action per page or region.
5. Prefer spacing and grouping over excessive borders and nested cards.
6. Use one standard card/control radius: 8px unless a component has a specific functional reason.
7. Use status colors only to communicate meaning.
8. Restrict glass effects to map/globe overlays.
9. The interface remains useful when maps, images, or providers fail.
10. Avoid decorative filler without a functional or orienting purpose.

## Voice

- Direct and calm.
- Prefer “Open ticket”, “Be there by”, “Next up”, and “Open map”.
- Explain uncertainty with labels like “Estimated”, “User-set buffer”, or “Open Google Maps for live directions”.
- Do not imply live routing, live traffic, or operational data when the app does not have a reliable source.

## Core Tokens

Use semantic roles rather than page-local raw colors. The tokens are defined on
`.root` in `components/trippy/ui.module.css` and mirrored on `:root` in
`app/globals.css`; keep the two lists in step.

```txt
                   Light      Dark
Background:        #f7f9fc    #0d1626
Surface:           #ffffff    #142035
Surface Subtle:    #f1f5f9    #1a2840
Surface Strong:    #e6eef5    #22324d
Text:              #15294b    #e5ecf6
Muted Text:        #66758e    #94a3b8
Muted Strong:      #626f87    #a7b4c8
Border:            #dbe3ed    #2a3a54
Primary:           #0788b7    #3db4e2
Primary Active:    #086f9c    #74cdef
Primary Soft:      #e6f5fa    #0f3348
On Primary:        #ffffff    #062130
Info:              #1678d2    #6aaff3
Success:           #1b907b    #45c7a8
Warning:           #d97820    #f0a24f
Danger:            #b94747    #f08585
```

Each status colour has a `-soft` fill and, for small text on that fill, a
`-text` value (`--trippy-info-text`, `--trippy-success-text`,
`--trippy-warning-text`, `--trippy-danger-text`). The base colours measure
2.9–4.4:1 on their soft fill, under the 4.5:1 small text needs, so badges and
cue chips use the `-text` value. Icons and fills keep the base colour.

Text on a primary fill uses `--trippy-on-primary`, not `white`.

### Dark palette

Every token above has a dark value, defined on `.themeDark` in
`ui.module.css`. Nothing in the app turns it on yet: it exists so the cues are
designed for both grounds, and `/design-system` previews it on a panel.
Before the app can switch to dark, the rules that still hard-code `white` or an
`rgba(...)` over the light ground need tokens (the next-action card's
secondary buttons, map markers, the timeline rail and dots, among others).

## Cues

Trippy guides with visual cues: colour, small icons and short words that say
what kind of thing an item is, where it sits in time, and whether anything
needs doing. The vocabulary is fixed here and built once in
`components/trippy/cues.tsx`; pages use those components rather than
colouring things themselves. `/design-system` shows every cue in light and
dark. See `docs/decisions/0019-visual-cues-fixed-vocabulary.md`.

### Item type

One tint per kind of thing, used on the icon tile only (`TravelIcon`,
`PlaceIcon`). The tints are `--trippy-tint-*` tokens, each clearing 3:1 on its
tile.

```txt
Flight, airport          blue
Train, station           orange
Bus                      green
Transfer, city           teal
Stay, hotel              violet
Meal, restaurant         coral
Event, activity, venue   pink
Reminder                 orange
Custom, other            slate
```

A tint never colours text, a border or a background outside the tile, so it
cannot be read as a status. Train and reminder share orange, a known overlap
to settle when the add form is reworked (UX 4).

### Time

- **Past** (`timeCueClass("past")`): text in muted, the icon tile
  desaturated. Never faded with opacity on the whole row, which takes text
  under AA. Screen readers get "Earlier".
- **Now**: a 3px primary bar on the leading edge and a filled "Now" tag.
- **Next**: the same bar on a primary-soft row, and an outlined "Next" tag.
  Only one row in a list is now or next.
- **Later**: plain.
- **Countdown** (`CountdownChip`): "in 25 min", "in 3h 20m", "tomorrow",
  "in 12 days". Neutral; primary inside the last hour. It never turns warning,
  because the app does not know if you are late. Once the moment passes the
  chip disappears rather than counting up.

### Gaps

`GapCue`, between two items:

- **Free time**: a quiet dashed line, "Free time 3h 20m".
- **Overnight**: a quiet solid line and a moon, "Overnight". No duration.
- **Tight** (under 1 h): a solid warning line, a warning icon, "Tight 30m".
- **Overlap**: a solid danger line, "Overlaps by 15m".

Only tight and overlap are coloured: they are the gaps to act on.

A gap is one line whatever its length. It is not drawn to scale: a night took
more of the page than the flight before it.

### Booking state

`BookingStatus` and `PaymentStatus`, each an icon and a word:

```txt
Planned     dashed circle   neutral
Booked      check circle    success
Done        double check    neutral
Cancelled   ban             danger

Unpaid      wallet          warning
Part paid   wallet          warning
Paid        wallet          success
Unknown     (nothing shown)
```

Payment "unknown" shows nothing: most plans never say, and a chip for it is
noise.

### Missing details

`MissingHint` names what is missing, one hint each: "No time", "No date",
"No place", "No address", "No ticket", "No reference", "No check-out". A hint
is not an error: it is outlined with a dashed border and has no fill. Never
show a bare count ("3 missing") where the details can be named; a summary
that has to count links to where they are named.

### Restraint

- Semantic tokens only. No raw hex or rgba colour in a component; a new
  colour is a new token, added here first.
- Colour is never the only signal. Every cue has a word or an icon too.
- At most one accent per card. When a card has several states, the most urgent
  keeps its colour and the others render `quiet` (icon and word, neutral).
  Order: danger, warning, now/next (primary), success, info.
- Type tints are not accents: they stay on the icon tile.
- No new colours outside the token set, and no cue invented on a page. A
  state this section does not cover is added here, then to `cues.tsx`.

## Typography

Both faces are loaded and self-hosted through `next/font/google` in
`app/layout.tsx`. They are not assumed to be present on the reader's machine:
the previous `Inter, system-ui` and `Georgia, "Times New Roman", serif` stacks
were never loaded, so every user saw whatever their OS supplied.

- **Inter** for the interface, as a variable font. The UI uses weights 650, 750,
  760 and 850 as well as the usual cuts, and a static face rounds those to the
  nearest available weight, flattening the hierarchy.
- **Fraunces** for the editorial heading treatment, applied only where the
  component system already calls for it: the dashboard hero, the globe selection
  and trip titles, the timeline section heading, and the metric card figures.
- **Fraunces weights:** page titles of 30px and up (landing headline, sign-in
  title, legal page title, page heading, globe hero, trip title) are 700;
  section headings, the wordmark and metric figures are 600. See
  `docs/decisions/0025-page-titles-at-700.md`.

```txt
Caption:       12px
Secondary UI:  14px
Body/control:  16px
Card heading:  20px
Page heading:  28–32px
Hero heading:  40–48px
```

Do not scale font size with viewport width. Letter spacing stays at `0`.

## Motion

Four tokens, defined on `.root` in `components/trippy/ui.module.css` and
mirrored on `:root` in `app/globals.css`:

```txt
--trippy-ease:        cubic-bezier(0.2, 0.7, 0.3, 1)
--trippy-motion-fast: 140ms   hover and press colour changes
--trippy-motion-base: 220ms   popovers, tab indicator, segmented controls
--trippy-motion-slow: 320ms   drawer, modals, scrims
```

- One curve. It is the one the landing page load sequence already used, so the
  product moves a single way rather than several.
- Three durations, not five. Before this the app had 120/140/150/160/180ms —
  five names for one perceived speed — and no token at all.
- Do not hardcode a duration or an easing in a `transition`. Longer, staged
  animations (the landing sequence, the loading line) keep their own timings.
- Every transition must be covered by `prefers-reduced-motion: reduce`. Anything
  that moves or fades needs it, not just the obvious ones.

## Navigation

- Desktop and tablet use the sidebar; below 860px it collapses to a drawer.
- **Phones (≤640px) use a floating bottom tab bar** and no drawer. It is inset
  from the edges, clears the home indicator with `env(safe-area-inset-bottom)`,
  and sits at `z-index: 25` — above the page, below every modal, so full-screen
  dialogs and the media viewer still cover it.
- The bar sits inside a full-width dock. A floating bar leaves gaps at its
  sides and below it, and a tap in one of those gaps would otherwise reach the
  page underneath; the dock catches them.
- Pages clear it with `--trippy-tabbar-space`, which is `0` above the phone
  breakpoint so a layout can add it unconditionally. A page that paints its own
  background must apply the clearance to *that* element, not to the content
  wrapper, or its background stops above the bar and leaves a visible seam.
- The active tab is filled, using the same soft fill and text colour the sidebar
  uses for its active item, so both navigations mark "you are here" the same
  way. It slides between tabs. Colour is never the only signal: `aria-current`
  carries it too.
- The bar is the one component that uses a 20px radius rather than the standard
  8px. This is the "specific functional reason" the radius rule allows: at 8px a
  detached bar reads as a card that slipped down the page. The bar itself stays
  opaque.
- The dock is the one place outside a map or globe that uses a blur. It is on
  the dock, never the bar, and exists to separate chrome from content: page
  elements passing behind are blurred and faded, and the effect is masked at the
  top so it dissolves rather than drawing an edge of its own.

## Components

- Use Lucide as the icon set.
- Use icon buttons for compact commands where the icon is familiar and labeled.
- Use segmented controls for view modes, toggles for binary settings, and menus/selects for option sets.
- Keep cards to individual repeated items, modals, and genuinely framed tools.
- Do not put cards inside cards.
- Keep form sections to a maximum of two visual levels: major section and field group.
- A form starts from what kind of thing is being added (type tiles), then asks
  only for that type's fields. What identifies a booking (times, places,
  reference, ticket) stays in view; the rest waits under one "More details".
- A date and time is two parts, date then time. A date can be filled in ahead
  of the time from where the form was opened; it is never saved without one.
- Generated timeline item types should not show title override controls; custom/reminder items can have direct titles.

## Timeline Hierarchy

Primary:

- Time and “Be there by”.
- Generated display title.
- Ticket/map actions.
- Exact place or route endpoints.

Secondary:

- Provider.
- Booking reference.
- Payment/cost.
- Documents.
- Checklist.
- Generated moments.

Technical map/provider data belongs in collapsed advanced details.

On an item's own page the primary facts sit together in one "At a glance"
card, each once: a time is not repeated in a second card, and a flight's
arrival sits beside its departure. Housekeeping (last updated, generated
moments, map data) goes in a collapsed "Details" at the bottom.

## Accessibility

- Every interactive component supports keyboard use and visible focus.
- Color must not be the only meaning indicator.
- Buttons must have visible labels or accessible labels.
- Text must fit within controls across mobile and desktop widths.
- Empty, error, permission, offline, and provider-unavailable states use the
  shared system surface: a panel with an icon, a heading, and one action.
- A page shown from the offline copy is not an error: it keeps its content and
  gets a neutral strip above it ("**Offline.** Showing the copy saved on this
  device on …"), which becomes "**Back online.**" with a Refresh button. The
  bold word carries the state, not colour.
- Waiting is not one of them. A wait is shown on the top edge of the workspace
  as a 2px progress line, never as a panel. Loading used to borrow the error
  panel, which made every fetch look like a status report and left a 480px box
  that jumped when the content arrived.
- Do not show a blocking screen for a wait that is normally under a second.
  Render the chrome, which does not depend on the answer, and let the line carry
  the wait.
