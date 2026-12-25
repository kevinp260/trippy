# Creating a trip and adding a plan

## 1. Adding a booking starts with a wall of choices and headings · Must fix

**Seen, phone, a flight.** After choosing Flight on the tiles, the form opens with a page title, a
paragraph, "Timeline editor / New booking plan", then "Type and name" with all ten kinds again. The
first field is 998 px down and Create item 2,257 px, with 24 inputs and 27 buttons in between.

- "Leg 1" shows move up and move down arrows although there is one leg.
- Each end has "Saved trip places", a separate "Add a place" button and "No time yet? Place it near
  another item".
- "Planning defaults" and "Starting from: A day" sit below the button and change nothing.
- The save button scrolls away.

**Fix:**
- One sheet: a line where you type or paste ("Dinner at Biarritz Sunday 21:00"), read by simple
  rules in the browser, with a preview you confirm. Kinds below it for those who prefer a form.
- A kind opens four or five fields: where, when, reference, ticket. Everything else is one More.
- Second legs, "no time yet" and time zones appear when asked for. Save stays in view.
- No heading twice, no side panels.

## 2. Creating a trip asks for seven things · Should fix

**Seen.** Title, main location, start, end, time zone, currency, description, then a "Timeline
context" box that repeats four of them. The main location is plain text, so a new trip does not
appear on the globe (`#20`).

**Fix:** where and when. The place gives the first destination, the time zone and the currency, and
the title is made from it. All can be changed in trip settings.

## 3. An empty trip does not help you start · Should fix

**Seen.** See trip 2. An empty trip is where a planner is most useful.

**Fix:** a short list made from what is missing: how you get there, nights without a stay, how you
move between cities. Each one opens Add on that kind. Everything it needs is already in the trip's
dates, destinations and plans.
