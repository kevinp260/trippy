# 0040 — Waiting has the shape of what is coming

- **Status:** Accepted
- **Date:** 2026-12-26

## Context

While a page or a photo was on its way, its place was blank. Only a thin line
along the top said that something was happening, and after a tap on a trip not
even the page changed until the server had answered. Kevin asked for skeletons,
and for progress bars that feel good even when the progress is simulated.

`docs/DESIGN.md` had ruled out anything but the line, because loading used to
borrow the error panel: every wait looked like a report, and the page jumped
when the panel went.

## Decision

- A page with nothing to show has the shape of its own content: a trip's band
  and rows, a day's pictures, a list. It appears 120 ms late, so a quick answer
  never flickers. The line along the top stays.
- It is there from the tap. The trip page and Memories have a `loading.tsx`,
  which Next fetches ahead of time and shows without asking the server.
- **Going back is instant.** The last 40 answers of the server stay in memory
  (`lib/recent-answers.ts`). A page opens on what it showed a moment ago and
  asks again behind it. They are not written to the device, any change empties
  them, and so does signing out.
- A photo or a video in a grid has an icon and a bar until it is in. Nobody
  knows how long it takes, so the bar is a guess: quick at first, then slower,
  never full before the picture is there. In the viewer a photo shows its real
  progress.
- What does not come says so. A photo is given 90 seconds, a page's data 30.
  Then there is "Try again", never a bar without an end.
- Only what is on or near the screen is fetched, and what is scrolled past
  before it arrived is dropped (`kit/use-media.ts`).

## Alternatives

- A spinner in each tile. Many turning at once are restless, and a spinner says
  nothing about getting closer.
- Keeping answers on the device for every trip. That is what the offline copy
  does for two trips, under rules the Privacy Policy states (0024).
- A data library such as SWR. It does this and much more; the part needed here
  is a map of 40 entries.

## Consequences

- A page opened again can show something that changed on another device, for as
  long as the refresh takes. If the refresh fails, the plan stays and says that
  it is from a moment ago.
- A new page needs its waiting shape next to it (`components/trippy/loading.tsx`).
- The trip page lives in the route group `(plan)`, so that its waiting shape is
  not also shown on the way to Memories. Its address is the same.
