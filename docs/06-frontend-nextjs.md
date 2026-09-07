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
    globe/page.tsx
    dashboard/page.tsx
    today/page.tsx
    trips/page.tsx
    trips/new/page.tsx
    trips/[tripId]/page.tsx
    trips/[tripId]/edit/page.tsx
    trips/[tripId]/memories/page.tsx
    trips/[tripId]/print/page.tsx
    trips/[tripId]/sharing/page.tsx
    trips/[tripId]/timeline/new/page.tsx
    trips/[tripId]/timeline/[itemId]/page.tsx
    share/[token]/page.tsx
    privacy/page.tsx
    terms/page.tsx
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

- `/` — login/register landing page; authenticated users continue to `/globe` by default. Offers Google sign-in when `NEXT_PUBLIC_GOOGLE_CLIENT_ID` is set.
- `/auth/forgot-password` — request a password reset link.
- `/auth/reset-password/[key]` — choose a new password from an emailed link.
- `/auth/verify-email/[key]` — hands an emailed confirmation key to the backend.
- `/verify-email-required` — gate shown while an account is unverified.
- `/globe` — authenticated globe-first travel overview with total trip, destination, and memory counts. Mobile uses a scrollable section layout with an unobstructed interactive globe.
- `/dashboard` — compatibility redirect to `/globe`.
- `/today` — current/upcoming trip day view.
- `/trips` — searchable trip library with current, upcoming, and completed filters.
- `/trips/new` — create trip.
- `/trips/[tripId]` — trip guide, timeline, editable saved-place library, destinations, and map. Owners and editors can correct a saved place's name, address, locality, country, and coordinates in place, preserving every existing reference; provider identity fields remain read-only.
- `/trips/[tripId]/edit` — trip settings.
- `/trips/[tripId]/timeline/new` — create timeline item or booking plan.
- `/trips/[tripId]/timeline/[itemId]` — item details with edit mode.
- `/trips/[tripId]/memories` — access-controlled trip media with an accessible-trip switcher, grid/list browsing, and a responsive full-media viewer.
- `/memories` — resolves the current trip and opens its memories.
- `/trips/[tripId]/print` — print-friendly itinerary.
- `/trips/[tripId]/sharing` — owner-managed sharing.
- `/share/[token]` — invite acceptance flow.
- `/profile` — account details, username, password, reminders, data export, and account deletion.
- `/privacy` — Privacy Policy. Public, no auth guard. Rendered from `content/legal/PRIVACY_POLICY.md`.
- `/terms` — Terms of Service. Public, no auth guard. Rendered from `content/legal/TERMS_OF_SERVICE.md`.
- `/design-system` — development-only component catalog.
- Do not add versioned product route trees; the upgrade has been merged into the primary route tree.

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
