# 0038 — Each trip shows its own coast, and the globe opens to the full screen

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

Most trips in the list have no cover, so every row showed the same suitcase. On
a phone the globe in the head of the list turned under a finger that meant to
scroll, and stayed turned: with 17 trips in Europe it showed Greenland. It could
not be made larger.

## Decision

- **A trip without a cover shows a small map** of the coast around its places,
  with the places on it in order (`MapThumb`). It is drawn in the browser from
  our own file of the world's outlines, `components/kit/land.json`.
- **In the head of the list the globe is a picture.** It scrolls with the page.
  A tap opens it over the whole screen (`/trips?open=globe`), where it turns and
  pinches, and a tapped place shows its trip. Back closes it.
- **The globe faces where most trips went,** not a fixed point.
- Cloud covers the edges of the picture. The bank at its foot has the page's own
  colour, so the globe has no hard edge.
- **A trip without dates whose name holds a past year** ("Summer 2022") is
  listed under that year. "No dates yet" is for what may still come. Nothing is
  saved: give the trip dates and they count.
- `/trips` has the same heading as Memories and Find.

## Alternatives

- **Satellite pictures of each place.** They would send every trip's location to
  the tile provider as soon as the list opens, which the Privacy Policy does not
  say, and the provider's free licence is for non-commercial use.
- **A photo from the trip.** Best of all, but photos are kept in one size, so a
  list would download megabytes. It can come with small versions of photos.
- Flags. People already put them in the name, and ten trips to Greece look alike.

## Consequences

- `land.json` is 200 KB (70 KB sent), loaded once with the first list that needs
  it and kept with the other static files, so it works offline. It comes from
  Natural Earth, public domain, through `scripts/make-land.mjs`.
- The dialog holds the globe in both places, because moving the canvas to
  another element would start it again.
- The credit for the globe's pictures is on screen now. It fell below the globe
  before, because MapLibre's stylesheet is not loaded.
- **Before Trippy charges money**, the globe needs a commercial licence from EOX
  or other pictures: `NEXT_PUBLIC_MAPLIBRE_SATELLITE_TILES_URL` changes them.
