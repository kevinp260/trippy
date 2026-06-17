# Phase 02 — Backend MVP

## Goal

Implement the main API and database models.

## Deliverables

- Auth endpoints.
- Trip CRUD.
- Timeline item CRUD.
- Attachment upload/download/delete.
- External links.
- Checklist items.
- Timeline summary with gaps.
- Permission tests.

## Important details

- Use UUID IDs.
- Use DRF serializers/viewsets.
- Keep API under `/api/v1/`.
- Store datetimes in UTC.
- Keep item fields optional except trip/title/type.
- Protect attachment downloads.

## Acceptance criteria

- User cannot access another user's trip.
- User can create a trip and add incomplete timeline items.
- Timeline response returns sorted items and gap metadata.
- Upload validation works.
