# Phase 05 — Product Polish

## Goal

Add practical travel features after MVP is usable.

## Deliverables

- Today mode.
- Missing-info suggestions.
- Print itinerary.
- Calendar export.
- Search/filter timeline.
- Drag-and-drop manual order.

## Status

Implemented in the current codebase:

- Dedicated Today page backed by `/api/v1/timeline-items/today/`.
- Trip calendar export (`.ics`) and print itinerary route.
- Trip timeline search/filter controls.
- Manual-order mode with drag-and-drop persistence.

## Constraints

Do not overcomplicate the app. Every new feature must support the core goal: quick access to trip timeline, tickets, maps, and time gaps.
