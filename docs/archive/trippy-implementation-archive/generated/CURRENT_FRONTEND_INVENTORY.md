# Current Frontend Inventory

## Architecture

- Next.js 15.5.19 App Router, React 19, and TypeScript 5.7 were verified in the container build.
- Pages are route-based. Most application pages are client components using React state/effects and the auth context; there is no external state/query library.
- Authentication uses Next.js route handlers and HttpOnly cookies. `AuthProvider.authorizedRequest` sends app API calls through `/api/proxy` and refreshes tokens server-side.
- Forms are custom reusable React components. `react-aria-components` and `@internationalized/date` support accessible date/time controls.
- Styling is a single `app/globals.css` file with an existing small semantic color token set and responsive rules. Lucide is the only icon library.
- PWA manifest, icons, and a service worker exist.
- No frontend unit, component, E2E, or visual regression test tooling is configured. Production `next build` succeeds.

## Route inventory

| Route | Current purpose | Data source | V2 disposition |
|---|---|---|---|
| `/` | Login/register landing; authenticated users continue to `/v2` by default | Auth BFF | V2 default entry; explicit `next` remains supported |
| `/login`, `/register` | Auth aliases into landing experience | Auth BFF | Reuse with styling |
| `/auth/verify-email/[key]`, `/verify-email-required` | Verification redirect/resend state | Auth API/BFF | Reuse unchanged initially |
| `/dashboard` | Redirects to `/v2` | None | V2 default alias |
| `/trips` | Paginated draft/upcoming/past trip list | `GET /trips/` | Keep as legacy; refactor trip card into shared V2 primitive |
| `/trips/new` | Trip creation | `POST /trips/` | Reuse form and flow with new styling |
| `/trips/[tripId]` | Overview, filtering, known places strip, timeline, gaps, reorder, calendar, sharing links | Overview/timeline/calendar APIs | Highest reuse value; build V2 alongside it and preserve legacy route until parity |
| `/trips/[tripId]/edit` | Trip edit | Trip CRUD | Reuse with styling |
| `/trips/[tripId]/timeline/new` | Quick-add and plan form | Overview and nested plan create | Reuse logic/forms; V2 wrapper later |
| `/trips/[tripId]/timeline/[itemId]` | Plan/item edit, links, checklist, attachments | Item/plan/link/checklist/attachment APIs | Reuse behavior; split dense panels into shared V2 components |
| `/trips/[tripId]/sharing` | Share links and collaborator management | Sharing APIs | Reuse unchanged initially |
| `/trips/[tripId]/print` | Printable itinerary | Overview API | Reuse unchanged |
| `/today` | Date-local current-day timeline | Today API | Direct base for V2 current-trip dashboard vertical slice |
| `/share/[token]` | Authenticated invite acceptance | Share join API | Reuse unchanged |
| `/v2` | Real-data globe dashboard and trip library | Globe and selected trip map-data APIs | Phase 5 integrated; legacy `/trips` remains rollback path |
| `/v2/trips` | Neutral searchable trip library with status filters | Globe trip aggregate | Normal V2 trip-library route; dashboard selection does not alter this destination |
| `/v2/trips/[tripId]` | Real-data trip header, timeline/gaps, detailed map, selected places, manual place fallback | Overview and map-data/place APIs | Phase 5 integrated; existing trip/edit tools remain linked |
| `/v2/trips/new`, `/v2/trips/[tripId]/edit` | V2-native trip create/edit wrappers around the shared validated form | Trip CRUD | Normal V2 trip workflow |
| `/v2/trips/[tripId]/timeline/new` | Quick-add presets and plan creation; Start from scratch defaults to a custom item | Overview and plan create APIs | Normal V2 timeline create workflow |
| `/v2/trips/[tripId]/timeline/[itemId]` | Read-first plan/direct-item detail, structured edit mode, legs, links, checklist, attachments, occurrences, metadata, and delete | Item, plan, link, checklist, attachment, and timeline APIs | Normal V2 timeline detail and edit workflow; legacy route remains rollback-only |
| `/v2/trips/[tripId]/memories` | Private location-filtered photo/video gallery and upload controls | Trip, map-data, and media APIs | Phase 5 integrated; recap action visibly deferred |
| `/v2/today` | Client-selected current/upcoming trip dashboard | Globe, dashboard, weather, and map-data APIs | Phase 5 integrated; weather/provider unavailable states explicit |

## Reusable components

- Strong V2 candidates: `AppShell`, `AuthGuard`, `TimelineCard`, `TimelineList`, `TimelineGap`, `KnownPlacesStrip`, `StatusBadge`, `EmptyState`, `InfoRow`, form field controls, `TripForm`, `TimelinePlanForm`, and `SharingPanel`.
- Timeline cards already prioritize be-there times, tickets, maps, status, attachments, and gaps.
- `timeline-meta.tsx` retains the legacy domain labels, while `v2-travel-components.tsx` centralizes V2 semantic travel/place presentation. Both use Lucide; V2 pages must use the shared V2 mapping instead of page-local colours.
- Current CSS components rely on broad global selectors. Phase 1 should introduce centralized V2 tokens/components without page-specific visual patches.

## Phase 5 integration state

- Typed adapters convert globe/map API responses into the established MapLibre and Google map contracts. Structured records take priority; unlinked legacy coordinates and name-only locations remain fallbacks. Name-only records are listed and linked to external search but never plotted as exact points.
- All four V2 screens use `AuthGuard` and the same-origin authenticated proxy. Loading, empty, permission/error, provider-unavailable, and reduced-motion states remain present.
- Private media uses browser multipart upload and authenticated proxy streams; desktop/mobile gallery states are implemented.
- The shell search queries only the authenticated user's globe dataset and navigates to matching V2 trips/destinations; it does not call Google.
- Google place autocomplete mounts only when `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is set. Maps URL verification and manual name/address/coordinate review remain available without credentials.
- Legacy routes remain directly addressable for rollback, but V2 navigation hides legacy tool links unless `NEXT_PUBLIC_SHOW_LEGACY_TOOLS=1`.
- Recap generation is visible but disabled until a real worker/storage lifecycle is approved.
- Deterministic Phase 2 fixtures remain in the tree as a visual rollback/reference, but product routes use real APIs.
- Phase 5 Playwright evidence covers eight route/viewport combinations under `generated/screenshots/phase-05/`.
- A post-Phase-5 parity audit found that the original four-screen specification omitted a standalone trip library and read-first timeline item details. The remediation and remaining gaps are recorded in `generated/TRIPPY_TRIP_TIMELINE_PARITY_AUDIT.md`.

## Chosen migration shape

Continue using the existing frontend and temporary `/v2/...` routes. Keep current routes as the rollback path through Phase 6 parity and user acceptance. Do not create a second frontend service.
