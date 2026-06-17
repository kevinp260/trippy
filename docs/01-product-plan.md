# 01 — Product Plan

## Core entities

- Trip
- Timeline item
- Attachment
- External link
- Checklist item
- Trip participant/share access

## Required user flow

1. User registers/logs in.
2. User creates a trip.
3. User adds timeline items.
4. User uploads ticket files or adds ticket/app URLs.
5. User adds optional times, be-there-at times, map links, notes, and references.
6. User opens the trip timeline.
7. App sorts items and shows gaps.
8. User opens ticket/map quickly during the trip.

## Timeline item types

Use these default item types:

- Flight
- Train
- Bus
- Hotel
- Concert/Event
- Activity
- Restaurant
- Transport
- Reminder
- Custom

Do not make item type behavior too strict. Type should guide UI labels and suggested fields, not block users.

## Useful MVP fields

For each item:

- Title
- Type
- Start datetime
- End datetime
- Be-there-at datetime
- Location name
- Address
- Maps URL
- Provider name
- Reference code
- Notes
- Status
- Cost amount/currency
- Payment status
- Manual order

## Gap calculation

Between sorted items, calculate:

- Duration until next item.
- Label:
  - `tight`: less than 1 hour
  - `manageable`: 1 to 3 hours
  - `free_time`: more than 3 hours
  - `overnight`: next item is on a later calendar day
- Optional warning text.

Prefer using the next item's `be_there_at` when available. Otherwise use its `start_at`.

## Missing-information suggestions

Show suggestions, not validation errors:

- No ticket/link attached.
- No map location.
- No be-there-at time for travel/event item.
- No reference code.
- Gap is tight.

## Phase 2 enhancements

- Read-only shared trip links.
- Calendar export.
- PDF/print itinerary.
- Today mode.
- Checklist due dates.
- Lightweight participant management.
- Search/filter timeline items.

## Phase 3 enhancements

- Item templates.
- Drag-and-drop ordering.
- Duplicate trip.
- Offline-friendly mobile web caching.
- Future mobile app.
- Optional email/PDF parsing.
