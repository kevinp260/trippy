# 0034 — A trip looks different before and after it

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

The plan screen (0029) was made for the days of a trip. Before it, the screen
was a list of empty days, which is when a planner is needed most. After it, the
plan is history and the pictures are what people come back for.

## Decision

- **Before:** the band is the globe with the trip's places and the days to go.
  Under it, what still has to be sorted: a way there, nights without a stay, a
  way between two cities, then the way back. Each opens Add on that kind. A trip
  without dates or places asks for those. Things without a day are ideas, drawn
  hollow, and nothing is said to be missing from them.
- **After:** a picture is the cover, with the days, cities, photos and what the
  plans cost. Then the trip's days in pictures, five a day, opening in the same
  viewer as Memories. The plan is one tap away under them. A finished trip
  without pictures shows its plan.
- What is left to sort is worked out in the browser (`to-sort.ts`) from what the
  page already loads. The cover is the trip's own `cover_image`, else its first
  wide photo.

## Alternatives

- Letting people hide a suggestion. It needs a place to keep that choice. Adding
  "at Ana's" as a stay settles the same question.
- Making the cover on the server. Worth it once a trip can be shared as a page.

## Consequences

- On a phone or a tablet a coming trip loads the globe, only after the page is
  up. On a wide screen the map beside the plan already shows the places.
- The cost shows only when every plan was in the trip's own currency.
- The viewer moved out of `memories.tsx` into `media-viewer.tsx`, and `Mosaic`
  joined the library.
