# 06 — Frontend Next.js Plan

## Framework

Use Next.js App Router with TypeScript.

Suggested structure:

```txt
services/frontend/
  app/
    page.tsx
    login/page.tsx
    register/page.tsx
    dashboard/page.tsx
    trips/page.tsx
    trips/new/page.tsx
    trips/[tripId]/page.tsx
    trips/[tripId]/timeline/new/page.tsx
    trips/[tripId]/timeline/[itemId]/page.tsx
    share/[token]/page.tsx
  components/
    layout/
    timeline/
    forms/
    ui/
  lib/
    api/
    auth/
    formatters/
    validators/
  types/
```

## Route purpose

- `/` — landing page.
- `/dashboard` — overview of upcoming trips.
- `/trips` — trip list.
- `/trips/new` — create trip.
- `/trips/[tripId]` — trip timeline overview.
- `/trips/[tripId]/timeline/new` — create timeline item.
- `/trips/[tripId]/timeline/[itemId]` — item detail/edit.
- `/share/[token]` — read-only shared itinerary.

## API client

Create a single API wrapper:

```txt
lib/api/client.ts
```

Responsibilities:

- Base URL from env variable.
- Same-origin API request helpers for the Next.js auth/proxy layer.
- JSON parsing.
- Error normalization.
- Upload support for attachments.

## Forms

Use one form pattern consistently.

Recommended:

- React Hook Form.
- Zod schemas.
- Server errors mapped back to fields.

## UI components

Core reusable components:

- `TimelineList`
- `TimelineCard`
- `TimelineGap`
- `QuickActionButton`
- `InfoRow`
- `StatusBadge`
- `EmptyState`
- `FileAttachmentList`
- `ExternalLinkList`
- `Checklist`

## Responsive behavior

Mobile should be first-class:

- Timeline cards stacked vertically.
- Sticky bottom action bar for trip detail page.
- Large tap targets.
- Quick buttons for ticket/map.
- Avoid dense tables.

Desktop:

- Timeline centered with detail side panel optional.
- Use cards, not complex grids.

## SEO

Private app pages do not need SEO indexing.

SEO matters for:

- Landing page.
- Marketing pages.
- Public shared pages if the user allows discoverability later.

Default shared trip pages should use `noindex` unless explicitly made public.

## Environment variables

Frontend env variables:

```txt
NEXT_PUBLIC_APP_ENV=dev|staging|prod
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1
INTERNAL_API_BASE_URL=http://backend:8000/api/v1
NEXT_PUBLIC_APP_URL=http://localhost:3000
```
