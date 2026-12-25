# Idea: the trip book

- **Status:** Idea, saved for later. Nothing here is decided or built.
- **Written:** 2026-12-25

## The idea

When a trip ends, Trippy already holds its route, bookings, tickets and photos
sorted by day. It drafts a printed book from them, and the person only swaps
photos and fixes words before ordering.

## Why it could work

- Polarsteps sells printed travel books, so people do pay for them. Some of its
  reviewers find the layout rigid, the price high, or the daily writing a chore.
- Wanderlog has a trip journal. No printed book is mentioned on its App Store
  page.
- Trippy's difference would be a draft made from the real bookings and tickets,
  with no diary to keep.

This comes from a quick look at reviews and store pages, not from talking to
buyers.

## What could follow

1. **One book from everyone:** friends add photos to a shared trip, and each
   orders a copy.
2. **Small keepsakes:** a route poster, postcards, a box for paper tickets.
3. **A trip as a gift:** a small printed plan to hand over before leaving.
4. **Pay per trip:** one price for the whole group instead of a subscription
   each.

## First test, before any feature

Make one book by hand from one of Kevin's own trips with his wife, and print a
single copy.

1. Pick a finished trip with photos, bookings and a few tickets in Trippy.
2. Pick the printer and get its size, page count, bleed and file format.
3. Lay out the PDF: cover, route map, one part per day, tickets, closing page.
4. Order one copy. Write down the full price, the days it took and the quality.
5. Note which pages could have been made without a person. Those are the ones
   to automate.

It is worth building if the two of them love the book, if most pages came from
data Trippy already has, and if the cost leaves room for a price people accept.

## Printing and delivery

| Option | What its site says | Still to ask |
|---|---|---|
| [House of Albumi](https://houseofalbumi.com/) | Printed photo albums, delivered across Albania | Price, sizes, whether it prints a ready PDF, partner terms |
| [Prodigi](https://www.prodigi.com/products/books-and-magazines/hardcover-photo-book/) | Hardcover photo books, 24 to 300 pages, A5, A4 or 21 cm square, ordered by API, ships worldwide, labs in the UK, EU, US, Mexico and Australia | Price, delivery cost and customs to Albania |

A local printer suits the first copy and buyers in Albania. An API printer suits
buyers abroad, because the order goes to a lab near them.

## What Trippy already has

- Bookings, travel legs and timeline moments (`apps/timeline`), which the trip
  page groups by day.
- Ticket files on items and plans (`TimelineItemAttachment`).
- Photos with capture date, place, width and height (`MediaAsset`), grouped by
  trip day (ADR 0026). Photos uploaded before that change have no capture date
  unless it was set by hand.
- A print view of the trip (`/trips/[tripId]/print`), made for paper itineraries
  and not for a book.

## What to watch

- **Photo size:** "Space saver" limits photos to 2048 px, about 17 cm at 300
  dpi. That is too small for a full A4 page. "Original" and "Balanced" keep every
  pixel.
- **Private details:** tickets show names, references and barcodes. Hide them by
  default.
- **Shared trips:** a book uses other members' photos. Decide who agrees to that.
- **Privacy pages:** sending photos and an address to a printer changes the
  Privacy Policy and the Terms. Follow `docs/legal/README.md`.
- **Maps:** check that the map provider allows its maps in a printed product that
  is sold.
- **Selling:** nothing in Trippy takes payments yet. Invoicing, returns and
  misprints need an answer before the first sale.

## Open questions

- Who buys it first: couples, families or friend groups?
- Is the book a one-off purchase, or part of a paid plan?
- Which trip is the test?
