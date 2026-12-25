# Home, trips and getting around

## 1. The phone home does not say what is next, or let you start · Must fix

**Seen, phone.** The first screen is a heading, a cropped globe with seven map buttons on it, and three
counters. During a trip a thin bar says "In Madrid · Next: Christmas lunch at Casa ...", cut short.
"Open trip" is 935 px down and "Add new trip" 1,264 px. With no trips, the first screen has no button
to create one.

**Desktop** does better: trip, globe and list are all in view.

**Fix:** open on the trip that matters now. The globe leads the list of trips, where it answers
"where have I been?".

## 2. Trips on a phone show no dates and no status · Must fix

**Seen and code.** `.tripRowMeta { display: none }` and the status badge are both hidden at phone width
(`styles.module.css`, about line 4117). Every row has the same pin icon. You cannot tell which trip is
next without opening it.

**Fix:** date on every row, a photo where there is one, and groups (now and next, then by year)
in place of the five filter chips. "1 destinations" goes too.

## 3. Tablets hide the navigation behind a menu button · Should fix

**Seen at 820 px.** The sidebar only shows from 860 px, and the bottom bar only up to 640 px. In
between there is a menu button, on a screen with plenty of room. DESIGN.md says tablets use the
sidebar.

**Fix:** a narrow rail with icons and words from 641 px up.

## 4. An empty Today sends you back to the globe · Should fix

**Seen.** "No trips yet" with one button, "Back to the globe". The useful button is "Create a trip",
as Trips and Memories already offer.

## 5. The raised centre button is a place, not an action · Should fix

**Seen.** The most reachable spot on a phone goes to the globe. People expect Add there, and adding a
plan takes four taps before the first field (Trips, the trip, +, the kind).

**Fix:** the centre button is Add, from anywhere.

## 6. Search has to be reached for · Nice to have

It is in the top corner on a phone, and it starts empty. The thing people look for in a hurry is a
ticket or a reference, so it can list the coming ones before you type.
