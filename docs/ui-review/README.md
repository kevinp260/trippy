# UI review: the whole app

> **History.** This describes the app as it was on 25 December 2026. The redesign
> it led to has since been built (`docs/decisions/0028` to `0037`). The findings
> are kept as written and were not checked again one by one. For how the app
> works now, read `docs/ARCHITECTURE.md` and `docs/DESIGN.md`.

_Reviewed 2026-12-25 on `main` (dfcbe85). No code was changed._

Kevin asked for a full review of Trippy's UI: easier, simpler, quicker to act on, right on a phone
without neglecting tablet and desktop, and a new direction to choose from. The feature set stays as
it is.

| File | Covers |
|---|---|
| [trip.md](trip.md) | Trip page, Today, the item page |
| [home.md](home.md) | Globe, trip library, navigation, search |
| [add.md](add.md) | Create a trip, add a plan |
| [memories.md](memories.md) | Memories |
| [entry-and-account.md](entry-and-account.md) | Landing, sign-up, invites, sharing, account |
| [direction.md](direction.md) | The new direction, Now first, with its choices and build batches |

## How it was checked

- **Rendered:** the production build of the frontend, in Chromium, at 390 × 844 (phone), 820 × 1180
  (tablet) and 1440 × 900 (desktop). Twenty screens at each width, plus the empty states of Globe,
  Today, Trips and Memories on a second account with no trips.
- **Data:** a stand-in API with sample trips. One in progress (8 days, 19 timeline items, 12
  places, 14 photos), one upcoming with nothing in it, five past, one without dates. Django itself
  did not run.
- **Not covered:** real Google maps (no key, so the fallback shows), real satellite tiles on the
  globe, push notifications, offline pages, real uploads, a real phone. Loading and error states were
  not forced.
- Each finding says **seen** (in the running app) or **code** (from reading only).

## The one big finding

**The app is sorted by kind of page, and a traveller thinks in moments.** Before a trip the
question is "what do I still need?", during it "what is next?", after it "what was it like?". Today
those answers are spread over Globe, Today, Trips, a trip page and Memories, and two of those pages
(Today and the trip page) show the same list in two designs.

## Measured on a phone, trip in progress

| | Today |
|---|---|
| Trip page length | 4,870 px, almost six screens, with earlier days already folded |
| First plan on the trip page | 1,047 px down, below the first screen |
| Text at 12 px or smaller on the trip page | 148 of 195 pieces |
| Controls under 40 px on the trip page | 46 of 80 |
| Flight form, first field / Create button | 998 px / 2,257 px down |
| Fields shown when creating a trip | 7 |
| Memories, 14 photos | 6,404 px |

## Priority at a glance

| # | Finding | Priority | Where |
|---|---|---|---|
| 1 | An invited person who creates an account loses the invite | Must fix | entry-and-account 1 |
| 2 | Today and the trip page are the same thing twice | Must fix | trip 1 |
| 3 | The plan starts below the first screen | Must fix | trip 2 |
| 4 | Free time takes more room than plans, in the warning colour | Must fix | trip 3 |
| 5 | Adding a booking starts with a wall of choices and headings | Must fix | add 1 |
| 6 | The phone home does not say what is next, or let you start | Must fix | home 1 |
| 7 | Trips on a phone show no dates and no status | Must fix | home 2 |
| 8 | Most text is 10 to 12 px and most controls are small | Must fix | trip 4 |
| 9 | "Password: Changing it signs out other devices" is not true | Must fix | entry-and-account 2 |
| 10 | Creating a trip asks for seven things | Should fix | add 2 |
| 11 | Memories shows cards, not photos | Should fix | memories 1 |
| 12 | The item page lists seven panels, most of them empty | Should fix | trip 5 |
| 13 | Tablets hide the navigation behind a menu button | Should fix | home 3 |
| 14 | The invite page looks like another product | Should fix | entry-and-account 1 |
| 15 | Words from building the app are on screen | Should fix | all |
| 16 | An empty Today sends you back to the globe | Should fix | home 4 |

## What already works, and stays

- **The Next up card.** Big time, countdown, place, reference. It is the best thing in the app and
  the new direction is built around it.
- **Search** finds a booking by city, company or reference in one go.
- **The cue vocabulary** (ADR 0019), in particular naming what is missing.
- **At a glance** on the item page: departure and arrival side by side, each in its own zone.
- Offline copies, reminders, photo dates from the file, and the globe as something to be proud of.

## Issues this touches

`#19` (trip page), `#20` (globe) and `#21` (smaller features) were planned as repairs to the
current layout. The UI parts of `#19` and `#20` are done by the batches in
[direction.md](direction.md). From `#21`, reminders list, cost summary, trip checklist,
duplicate and reorder are features and stay in that issue. `#22` (view-only link) is not touched.
