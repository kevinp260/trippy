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

The Trippy mark is a route shaped like a **T**, ending at an orange destination pin. Use the blue light mark on light surfaces and the navy/aqua dark mark on dark surfaces. Keep the product name as live text beside the mark in application chrome.

- Use `trippy-mark-light.svg` and `trippy-mark-dark.svg` in explicit themes.
- Use `trippy-mark.svg` for browser icons and general-purpose PWA metadata. It is the light mark in both themes, so a tab looks the same everywhere.
- Use `trippy-maskable.svg` or its PNG derivatives where an operating system applies its own icon mask.

## Product Navigation

The authenticated home is **Now** at `/today`. The route list lives in
`docs/ARCHITECTURE.md`.

## Visual Principles

1. What is next is the page's focus: the trip, the map or the next thing to do.
2. The page is plain. Things are grouped by space and a title, not by boxes.
   A filled shape means "this can be pressed or typed in", or it is the one
   card the page is about.
3. One main button per page or sheet. It is blue and says what it does.
4. **Orange means here or next, and nothing else.** Not a warning, not an
   accent, not a hover.
5. Big enough for a thumb: 16px text, nothing under 13px (tab labels 12px),
   every target at least 44px.
6. Status colours only carry meaning, always with a word or an icon.
7. The page stays useful when a map, an image or a provider fails.
8. Nothing decorative without a purpose.

## Voice

- Direct and calm.
- Prefer “Open ticket”, “Be there by”, “Next up”, and “Open map”.
- Explain uncertainty with labels like “Estimated”, “User-set buffer”, or “Open Google Maps for live directions”.
- Do not imply live routing, live traffic, or operational data when the app does not have a reliable source.

## The library

Everything a screen is made of comes from `services/frontend/components/kit/`,
imported from its `index.ts`. `/design-system` (development only) shows all of
it. A page's own stylesheet places parts; it does not draw new
ones. A state or a part that is missing goes into the kit first. See
`docs/decisions/0028-one-component-library.md`.

| Part | For |
|---|---|
| `Button`, `LinkButton`, `IconButton`, `IconLink`, `FileButton`, `ButtonRow` | Acting. `primary` once per page, `secondary` beside it, `quiet` for a way elsewhere, `danger` to destroy |
| `Badge`, `Count` | A short state. `hint` (dashed outline) for something not filled in |
| `BookingStatus`, `PaymentStatus`, `MissingHint` | The fixed words for booking, payment and missing details |
| `TypeTile`, `PlaceTile`, `Thumb`, `Avatar`, `People` | What or who a row is about |
| `Section`, `Lines`, `Line` | A titled part of a page and its rows. `to` goes deeper, `href` leaves Trippy, `onOpen` acts here |
| `Facts`, `CopyReference`, `Stats`, `Meter`, `Legs` | Values: labels, a booking reference, counts, storage, a journey's two ends |
| `Band`, `BandDays`, `BandTail` | The deep head of a trip, the days that stay on screen with one button at their end (the map), and the card that overlaps it. Inside it the tokens change meaning, so its parts read light on dark by themselves. `image` is a cover; `low` keeps it behind the title |
| `Countdown` | Days to go, on the band |
| `Mosaic` | A day's pictures edge to edge. `limit` ends it in how many more there are. Each has a bar until it is in, and "Try again" when it does not come. `even` with `chosen` is for picking one |
| `SkeletonBand`, `SkeletonChips`, `SkeletonList`, `SkeletonMosaic`, `Skeleton` | The shape of a page before its data is in |
| `LoadingBar` | How far along a file is. Without a `value` it is a guess that never arrives by itself |
| `PictureLine` | A trip in a list: picture, name, where, and the one thing to know |
| `MapThumb` | That picture: the trip's cover, or a small map of the coast it went to |
| `Pass` | The next thing, as a ticket. One per page |
| `PlanDay`, `PlanList`, `PlanRow`, `PlanGap`, `PlanNow`, `PlanNight`, `PlanAdd`, `DayStrip` | A plan by day, joined by the route line |
| `ActionGrid`, `ActionTile` | Two or three things to do with what is open |
| `Segmented`, `Chips`, `Switch`, `KindGrid`, `Answers` | Two to four views; a filter; on or off; what kind of thing; a question with its answers |
| `Field`, `TextInput`, `PasswordInput`, `SelectInput`, `SearchSelect`, `DateInput`, `DateTimeInput`, `CheckField`, … | Forms, with `FormStack`, `FieldGrid` and `FormPart` to lay them out |
| `Sheet`, `ConfirmDialog` | Anything over the page |
| `Menu` | What does not deserve a button |
| `StatePanel`, `Notice`, `Note`, toast | Nothing here; something true right now; a quiet sentence; it worked |
| `Disclosure` | Detail most people never open |

`Shell`, `PageHeading` and `Split` (`components/layout/`) are the frame.

## Core Tokens

Defined once, on `:root` in `components/kit/tokens.css`. Use a token by what
it means. No raw colour in a component.

```txt
                    Light      Dark
bg, surface         #ffffff    #0e1a2c   the page, and what lies over it
fill                #f0f5f8    #182840   controls and quiet cards
fill-strong         #e2ebf1    #223653
text                #15294b    #e8eff7
muted               #5b6b85    #a3b3c8
line                #dfe7ee    #26384f   between rows
control-line        #7b8ea2    #667c98   where an edge has to be seen
primary             #0c6d97    #5fc2e8   acting, and what is chosen
primary-strong      #0b4f71    #8bd6f3
primary-soft        #e1f0f7    #113a50
on-primary          #ffffff    #062130
deep                #0b4f71    #0a3650
way                 #f07a2b    #ff9148   here and next
way-text            #b14d0c    #ffae78
way-soft            #fff0e5    #3a2616
danger              #a93a2c    #ff9d8c   destroys, or needs care now
danger-soft         #fdeee9    #3a2029
success             #1b6b52    #6fd0ab   settled
success-soft        #e2f3ec    #12342b
route               #bcd8e5    #2b4a66   the line through a plan
sea                 #a9d5e8    #17506f   the small map of a trip
land                #f4eed9    #8fae9b
shore               #c9bf9a    #5f8272
```

White on primary is 5.8:1 and muted on the page 5.4:1. A soft fill carries its
own strong colour as text (`way-text` on `way-soft`), all above 4.5:1. Muted
text on `fill-strong` is right at 4.5:1, so keep it to the lighter fill.

Every button is 48px tall (`--trippy-control`), with words or with an icon
alone, so any two sit level beside each other and beside a field. `compact` only
makes one narrower.

A page starts 16px from the sides of a phone, and its title is `PageHeading`,
also over the globe. Its own buttons are icons there (`compact`), and go under
the title before they touch it.

Shape: 12px small, 16px controls and rows, 20 to 26px cards and sheets, a full
pill for chips and badges. Shadows only lift what floats: the Pass, a sheet, a
menu, a panel over a map.

### Dark

Dark follows the device, through `@media (prefers-color-scheme: dark)` in
`tokens.css`. There is no switch in the app. Paper is always white. A colour
that is not a token needs its own look in the dark: the globe is the same map
turned down, the Google map is asked to follow the device, the toast swaps its
ground and its words, and the Google button stays white by Google's rules.
`--trippy-card` is the Pass, which in the dark is lighter than the page.
`/design-system` shows the palette the device is set to.

## Cues

The words and states are fixed (`docs/decisions/0019-visual-cues-fixed-vocabulary.md`);
the kit draws them.

**Type.** One colour per kind of thing, on the round tile only, behind a white
icon: flight and airport blue, train brown-orange, bus and transfer green, stay
violet, meal red, event and activity pink, reminder and other slate.

**Time.**

- Past: muted text and a grey tile. Never faded with opacity.
- Now and next: the tile turns orange with a ring. The Now marker stands on the
  line and the card on top names the next one, so the row needs no badge.
  At most two rows in a plan have it: what is on, and what follows.
- An idea with no time yet: an outlined tile.
- A countdown reads "in 25 min", "in 3h 20m", "tomorrow", "in 12 days". It goes
  when the moment has passed and never says you are late, because the app does
  not know.

**Gaps**, on the line between two rows: free time inside a day is quiet;
overlapping, and tight (under 1 h with a way to go in it), are a dotted red
line with an icon and words. A taxi from the hotel you leave, or one that
reaches a train before its "be there by", is not tight
(`docs/decisions/0042-a-warning-is-worth-reading.md`). A gap is one line, not drawn to scale. Between days there is no gap:
the day ends with where you sleep.

**Booking and payment.** Booked and paid are green, cancelled, unpaid and part
paid red, planned and done neutral. Payment "unknown" shows nothing.

**Missing details.** `MissingHint` names each one: "No time", "No ticket". It
is an outline, because it is not an error. A count always leads to where they
are named.

Colour is never the only signal. On one card the most urgent state keeps its
colour and the others are `quiet`.

## Typography

Both faces are self-hosted through `next/font/google` in `app/layout.tsx`.

- **Inter** for everything that is used.
- **Fraunces** for names: page titles, sheet titles, the figures in `Stats`.
  See `docs/decisions/0025-page-titles-at-700.md`.

```txt
Tab label             12px
Badge, map marker     13px
Second line of a row  14px
Label, chip, help     14 to 15px
Body, control, row    16px
Section title         18px
Sheet title           22 to 24px
Page title            28 to 32px
A time on the Pass    40px and up
```

Do not scale text with the width of the screen inside the app.

## Motion

```txt
--trippy-ease:        cubic-bezier(0.2, 0.7, 0.3, 1)
--trippy-motion-fast: 140ms   hover and press
--trippy-motion-base: 220ms   menus, chosen states
--trippy-motion-slow: 280ms   sheets
```

One curve, three lengths, no hard-coded ones. Everything that moves stops under
`prefers-reduced-motion: reduce`.

## Navigation

- **Now, Trips, Add, Memories, Find.** Four places and one action, in that
  order on every screen.
- **Phones (≤640px)**: a bar along the bottom, over the home indicator, with
  Add as a filled square in the middle, inside the bar like the rest. There is no bar at the top: a page has its own
  heading, and the account is a face in its corner.
- **Above 640px**: a rail with an icon and a word for each place, Add first,
  the account at its foot.
- **Above 1080px**: a trip and the list of trips are a column of 480px with a
  map or the globe filling the rest. A sheet lies over the map, not dimmed.
- A page clears the tabs with `--trippy-tabbar-space`, which is `0` on wide
  screens, so a layout can add it without asking.
- The place you are in is filled and carries `aria-current`.

## Building a screen

- Icons are Lucide. An icon alone needs a label.
- A sheet is for a short job on top of the page. It comes from the bottom on a
  phone and from the side on a wide screen, closes on a drag, a tap outside or
  Escape, and gives focus back. `locked` keeps a stray tap from throwing work
  away. Only `ConfirmDialog` is centred. A longer job is steps inside one sheet
  (`onBack`), not a sheet on a sheet. What is open is in the address
  (`lib/sheet-url.ts`), so back closes it.
- A confirmation says what will be gone, and its button names the act.
- Adding starts with one line that takes what is typed or pasted. What was
  understood shows as the thing itself, and one button confirms it. Rules that
  are not sure take nothing.
- A form asks for where, when, the reference and the ticket. Everything else is
  one More, open by itself only when a saved plan has something in it. Words
  are the kind's own: Departs, Check in, Pick-up.
- The way on is in the foot of the sheet, in view however far one scrolls.
- A date fills in from where the form was opened; a time never does, and a date
  without a time is not saved.
- A place is one field: type, pick one of the trip's own, or ask Google. What
  was typed counts as it is.
- Generated timeline item types should not show title override controls;
  custom and reminder items can have direct titles.
- A button is never grey without a reason next to it. Where something is
  missing, let it be pressed and say what at the field.
- What failed is said in our words, through `formatRequestError`
  (`lib/request-error.ts`). An empty list and one that did not load are never
  the same sentence.
- Nothing floats over a list: whatever it covers is a button to somebody.
- Something that worked says so in a toast. Something that failed says so where
  it happened, and stays.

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

In an item's sheet the primary facts sit together at the top, each once: a time
is not repeated further down, and a flight's arrival sits beside its departure.
Everything else is one line that opens as a step in the same sheet.

## Accessibility

- Every interactive component supports keyboard use and visible focus.
- Color must not be the only meaning indicator.
- Buttons must have visible labels or accessible labels.
- Text must fit within controls across mobile and desktop widths.
- Focus is an orange ring, or a filled row inside a list. A control that hides
  the ring draws its own.
- Empty, error, permission, offline, and provider-unavailable states use the
  same `StatePanel`: an icon, a heading, and one action.
- A page shown from the offline copy is not an error: it keeps its content and
  gets a neutral strip above it ("**Offline.** Showing the copy saved on this
  device on …"), which becomes "**Back online.**" with a Refresh button. The
  bold word carries the state, not colour.
- Waiting is not one of them, and never borrows their panel. A page that has
  nothing to show yet has the shape of what is coming (`Skeleton…`), from the
  tap on, so nothing jumps when it fills. A page that was open a moment ago
  shows what it showed then, and refreshes behind it. The 3px line along the
  top says that something is on its way, in both cases.
- A photo or a video has its own place, icon and bar until it is in. The bar
  shows real progress where the size is known, and else a guess that slows down
  and stops short of the end. One that does not come says so and is pressed to
  try again.
- Under reduced motion a skeleton is still and a guessed bar does not move.
- Do not show a blocking screen for a wait that is normally under a second.
  Render the chrome, which does not depend on the answer, and let the line carry
  the wait.
