# 0030 — A plan item opens over its trip

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

An item had a page of its own. Opening one left the plan, and coming back lost
the place in it. The page listed seven panels, most of them empty on a new
booking.

## Decision

- An item is a sheet over the plan: from the bottom on a phone, from the right
  on a wider screen, where the plan stays in view.
- It opens on what 0022 put first: times in their own zones, the place, the
  reference with copy, and Ticket, Directions, Remind me. Without a ticket the
  first tile adds one.
- Checklist, links and files, the reminder and editing are one line each and
  open as a step inside the same sheet, with an arrow back. Delete is in Edit.
- The collapsed "Details" is gone. Marking one moment done, the time zone and
  the manual order are in Edit, where they were already.
- What is open is in the address: `/today?item=<id>` (`lib/sheet-url.ts`). Back
  closes it, a reload keeps it. The address changes through the browser's own
  history, not a page load, so it also works offline.
- `/trips/[tripId]/timeline/[itemId]` stays, because reminders point to it, and
  leads to the trip with the item open. The service worker does the same
  offline, so item pages are no longer copied to the device, only their data.

This replaces the page in 0022 and the item pages in 0024.

## Alternatives

- Next's intercepted routes. They need the server for every opening, so an item
  would not open without a connection, and Today and the trip would each need
  their own copy.
- State in the page only. Back would leave the trip instead of closing the item.
