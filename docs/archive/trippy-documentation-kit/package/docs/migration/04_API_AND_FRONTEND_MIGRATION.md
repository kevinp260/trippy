# API and Frontend Migration

## API compatibility

Preserve current API contracts while the legacy UI remains available.

Choose one strategy after inventory:

- Extend existing endpoints with backward-compatible optional fields.
- Add aggregate endpoints for V2 pages.
- Introduce `/api/v2/` only for materially incompatible response structures.

Do not duplicate source-of-truth data merely to simplify a dashboard response. Prefer service/query layers that aggregate existing models.

Potential V2 endpoint capabilities include:

- Trip overview and globe summary.
- Ordered timeline with calculated gaps.
- Trip places and general destinations.
- Current-trip dashboard summary.
- Media listing, signed upload request, and assignment.
- Place resolution/search proxy where backend mediation is appropriate.

## Frontend migration

If the existing frontend already uses the approved architecture, add V2 routes/components within it. Otherwise create a side-by-side V2 frontend and leave the legacy frontend intact.

Possible transition controls:

- Feature flag.
- Route group.
- `/v2/...` temporary routes.
- Separate local/staging hostname.

## Page-by-page rule

For each replaced page:

1. Inventory current functionality.
2. Build static V2 screen from shared components.
3. Add loading, empty, error, and permission states.
4. Connect existing APIs.
5. Add only necessary backend gaps.
6. Verify parity.
7. Keep rollback path.
8. Retire legacy screen only after acceptance.
