# 0021 — The add form starts from the type, and a date can come without a time

- **Status:** Accepted; the type page and form layout are superseded by 0032
- **Date:** 2026-11-06

## Context

Adding a booking was one long form that opened on "Custom" with every field
empty and the saved-place list open under each endpoint (issue #14, UX upgrade
#23). A ticket could only be attached after saving. The aim: adding a flight
from a gap should need only the times and the reference typed in.

## Decision

- **Type first.** A new item opens on large type tiles. A link that already
  names the type (a gap action, a quick-add preset) skips them, and "All
  types" goes back. In the form, the type can still be switched in place,
  keeping what was typed.
- **Defaults.**
  - The date comes from where the item was started: a day heading on the trip
    page (`?date=`), a gap (the earlier item's end), else today during the
    trip, else the trip's first day.
  - Currency comes from the trip.
  - From a gap, a transfer gets both ends and the gap's start time. The
    first leg of a travel plan also starts at the gap's two ends, so
    switching the type to Flight keeps them.
- **`DateTimeInput` has a date part and a time part.** The date part can be
  filled from the default, leaving only the time to type. The field reports
  no value until both parts are set, so a default date never saves as a
  made-up time. Every date-and-time field in the app uses it (plan form, item
  form, reminder).
- **Saved places** stay closed until something is typed.
- **Timeline placement** shows only for a moment without a time. Even then it
  waits behind "No time yet? Place it near another item", unless a placement
  is already saved.
- **Ticket in the form.** A file field and a link field are attached after the
  plan saves, through the existing plan link and attachment endpoints
  (`components/forms/attach-ticket.ts`). If attaching fails, the plan is
  still saved, and the item page says the ticket did not attach. The form
  does not stay up to be submitted twice.
- **More details.** Cost, payment, status, notes, time zone and manual order
  sit in one collapsible section. On an existing plan it opens by itself if
  any of them has a value, so nothing saved is hidden. Provider, reference
  and the ticket stay in view under "Booking".

## Alternatives

Not recorded. For the date default, pre-filling a whole date and time
(midnight, or the gap's start) was ruled out because an untouched field would
save a time nobody chose.

## Consequences

- No backend change and no change to what is stored.
- Every date-and-time field looks slightly different: two boxes instead of
  one.
- The type tiles, the "+" on day headings and the two-part field are new
  shared patterns; the item form (`timeline-item-form.tsx`) still uses its own
  "Advanced" section.
