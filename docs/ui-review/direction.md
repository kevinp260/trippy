# The new direction

> **History.** This is the plan as it was on 25 December 2026. Its batches have
> since been built; what was decided in each is in `docs/decisions/0028` to
> `0037`.

- **Status:** Now first, chosen by Kevin on 2026-12-25 (`docs/decisions/0027-now-first.md`)
- **Mock-up to press:** [Trippy new direction](https://claude.ai/artifact/Nq8GKRMhmoGkNteNpCcdN6)
  (private to Kevin). It has both directions and pictures of the current app, for before, during and
  after a trip, on phone, tablet and desktop.

## The idea: one trip, opened at the right moment

The trip changes shape, and the app opens on it.

| Moment | The trip shows |
|---|---|
| Before | Days to go, and what is still to sort |
| During | The next thing, then the days from today on |
| After | Its cover, its route and its days in photos |

One line runs through the whole app, taken from the Trippy mark: the route, ending in an orange
waypoint. **Orange means "you are here, this is next" and nothing else.** Today it also means free
time, trains, reminders and warnings.

## Direction A: Now first (chosen)

Opens on the trip that matters now. On a phone the bar has **Now, Trips, Add, Memories, Find**.

- **Now:** Today and the trip page as one screen. With no trip under way it is the next one. With
  nothing planned it is the last one, with a button to plan another.
- **Trips:** the globe, then every trip with its dates.
- **Add:** a plan, a ticket, photos or a new trip, from anywhere.
- **Memories:** photos by day.
- **Find:** coming tickets and references, and search as you type.
- Items, Add, trip settings, people and account are sheets, so you never lose your place.
- **Tablet:** a rail on the left. **Desktop:** the rail, the plan, and a map beside it, where an
  opened item also shows.

## Direction B: Globe first (not chosen)

The globe fills the screen and never leaves. You move by zooming, from world to trip to day, and the
plan slides over it. No tab bar.

## Which one

| | Now first | Globe first |
|---|---|---|
| Speed with one hand | Best | Good |
| Bad signal | Works as offline does today | The map is empty, and it is half the screen |
| Standing out | Good | Best |
| Work | Mostly rearranging what exists | A new map layer that joins MapLibre and Google |
| The globe | Leads Trips, no longer the first screen | Always there |

A was recommended because its first screen answers the question people open the app with, and it
works without a connection.

## Taps, counted from opening the app on a phone during a trip

| | Today | Now first | Globe first |
|---|---|---|---|
| See what is next | 0, cut short in a bar | 0 | 0 |
| Get directions to it | 2 | 1 | 1 |
| Show the flight home ticket | 3, plus four screens of scrolling | 2 | 2 |
| Add a dinner, before you type | 4 | 1 | 1 |
| Create a trip, fields shown | 7 | 3 | 3 |
| Add photos, before the picker | 2, then a form | 2 | 2 |
| Invite someone, from the trip | 3 | 2 | 2 |

## Kevin's choices

| Choice | Suggestion |
|---|---|
| Which direction | **Decided:** Now first |
| Reading what you type in Add | Yes, in the browser with simple rules, no AI and no cost. Booking emails and PDFs stay a later feature |
| Dark theme | Yes, following the phone. The palette exists |
| What an invite link allows | View only unless changed, as today |
| Size question on every upload | Ask once, keep it in settings |

## Build batches (for Now first)

Each is one PR into `main`, with a decision record where it changes one, and before and after
pictures at 390, 820 and 1440 px. The app stays usable after every one.

| # | Batch | Backend? |
|---|---|---|
| 1 | Fixes that hold in any direction: the invite link, the password line, dates on phone trips, empty Today, quiet gaps, plain words | No |
| 2 | The mock-up's whole component library on every screen, replacing the old one (Kevin, 2026-12-25: no mix of the two). Remove the unused components and the old styles | No |
| 3 | One plan screen: day strip, Next up, compact days. Today points to it | No |
| 4 | The item as a sheet | No |
| 5 | Navigation: Now, Trips with the globe, Add, Memories, Find. The rail and the desktop map | No |
| 6 | Add: one line or a kind, short forms. Create a trip from where and when | Small: first destination with a new trip |
| 7 | Find with tickets and references | No |
| 8 | Before and after: what is left to sort, and the trip in photos | No |
| 9 | Memories: photo grid, viewer, upload without the form | No |
| 10 | Trip settings, people, account, the invite page | Small, if the invite names the trip |
| 11 | Dark theme | No |

Batches 3 to 5 are the redesign. The open choices above are settled before the batch they belong to.
