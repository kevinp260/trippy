# 0042 — A warning is worth reading

- **Status:** Accepted
- **Date:** 2026-12-26

## Context

A review of the new interface found that the plan said things that were not so.
Every gap under an hour was "Tight", in red, also the 15 minutes between leaving
a hotel and the taxi from its door, and the 5 minutes between that taxi and a
train whose "be there by" already had the waiting in it. A day of travel was
always red. A trip with photos and no dates was "Before you go", without its
photos. Find said there were no tickets when it could not load them. The header
said Madrid over a day that said Barcelona. Kevin asked for all of it to be
fixed.

## Decision

- **Tight means there is a way to go and little time for it.** The server keeps
  labelling by the clock. The plan leaves out a tight gap when the next thing
  starts where the last one ended (same saved place, else the same name), when a
  transfer was added between the two, and when a ride reaches something that has
  its own "be there by", unless both ends are saved places and differ. From one timetable to the next (flight, train, bus) is
  tight anywhere, unless a "be there by" says it was thought of. When nothing is
  known about where, it still warns.
- **A trip without dates has been** when it has photos or a year gone by in its
  name, and nothing ahead on its plan. It opens on its photos and asks for its
  dates in one line.
- **Not loaded is not empty.** Find says that the tickets did not load, or that
  some did not, and offers to try again. No browser's or framework's own words
  reach a page (`lib/request-error.ts`).
- The day you change cities reads "Madrid to Barcelona".
- **The map button is at the end of the days**, which stay on screen, and in the
  band of a trip that shows no days. It used to float over the plan and cover
  the buttons of its rows. A pin carries its time in the plan, or the city.
- A phone reaches the account from every main page: the face stands beside a
  page's own buttons, and in the sheet behind a trip's dots, because a trip's
  corner has its people.

## Alternatives

- Teaching the server where things happen. Better in the end, since the calendar
  and the API would know too, but it needs places on both sides, and names are
  matched as written today. The rule is one small file and can move.
- A smaller floating map button, or one that hides while scrolling. It would
  still cover something at rest.
- Asking for dates before showing an undated trip's photos. Nobody looks for a
  form when they open last summer.

## Consequences

- Two places with different names for the same spot still warn. Picking the saved
  place settles it.
- An idea without dates that somebody adds photos to counts as a trip that has
  been, until it gets dates or a plan.
- On a narrow phone the days share their row with the map button, so one day
  fewer fits before they scroll.
