# 09 — Trippy UI Brandbook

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

The authenticated home is **Globe** at `/globe`. The old `/dashboard` path redirects to `/globe` and is not a product destination. Do not add versioned product route trees.

Primary routes:

- `/globe` — globe-first travel overview.
- `/today` — current/upcoming trip day view.
- `/trips` — searchable trip library.
- `/trips/new` — create trip.
- `/trips/[tripId]` — trip guide, timeline, places, and map.
- `/trips/[tripId]/edit` — trip settings.
- `/trips/[tripId]/timeline/new` — create timeline item/booking plan.
- `/trips/[tripId]/timeline/[itemId]` — timeline item details and edit mode.
- `/trips/[tripId]/memories` — private trip media.
- `/memories` — resolves the current trip and opens its memories.
- `/trips/[tripId]/print` — print-friendly itinerary.
- `/trips/[tripId]/sharing` — owner-managed sharing.
- `/profile` — account details, username, and password.
- `/auth/forgot-password` — request a password reset link.
- `/auth/reset-password/[key]` — choose a new password.
- `/auth/verify-email/[key]` — confirm an emailed address.
- `/verify-email-required` — unverified-account gate.
- `/design-system` — development-only component catalog.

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

Use semantic roles rather than page-local raw colors.

```txt
Background:        #f7f9fc
Surface:           #ffffff
Surface Subtle:    #f1f5f9
Surface Strong:    #e6eef5
Text:              #15294b
Muted Text:        #66758e
Border:            #dbe3ed
Primary:           #0788b7
Primary Active:    #086f9c
Primary Soft:      #e6f5fa
Info:              #1678d2
Success:           #1b907b
Warning:           #d97820
Danger:            #b94747
```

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

## Accessibility

- Every interactive component supports keyboard use and visible focus.
- Color must not be the only meaning indicator.
- Buttons must have visible labels or accessible labels.
- Text must fit within controls across mobile and desktop widths.
- Empty, error, permission, offline, and provider-unavailable states use the
  shared system surface: a panel with an icon, a heading, and one action.
- Waiting is not one of them. A wait is shown on the top edge of the workspace
  as a 2px progress line, never as a panel. Loading used to borrow the error
  panel, which made every fetch look like a status report and left a 480px box
  that jumped when the content arrived.
- Do not show a blocking screen for a wait that is normally under a second.
  Render the chrome, which does not depend on the answer, and let the line carry
  the wait.
