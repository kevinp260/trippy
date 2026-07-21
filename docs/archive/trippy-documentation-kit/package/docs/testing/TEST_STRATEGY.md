# Test Strategy

## Test layers

- Backend model/service tests.
- API contract and permission tests.
- Migration tests against cloned realistic data.
- Frontend component tests where useful.
- End-to-end Playwright tests for critical flows.
- Visual regression tests for approved screens.
- Provider adapter tests with mocked responses.
- Upload/media processing tests.

## Critical flows

- Existing users/trips remain accessible after additive migrations.
- Create/edit trip and timeline item.
- “Be there at” and gap calculations across dates/timezones.
- Select structured place and reuse it.
- Fallback to custom/manual place.
- Globe marker selection and globe-to-map transition.
- External Google Maps URL generation.
- Ticket access.
- Signed media upload, finalize, list, and authorization.
- Current-trip dashboard aggregation.
- Provider outage fallbacks.

## Map testing

Avoid brittle tests against live provider pixels. Test:

- Component state and controls.
- Marker data/selection.
- Provider initialization.
- URL generation.
- Graceful failure.
- A small number of manual/visual live-provider checks in allowed environments.

## Data integrity

Before and after migration tests compare:

- Row counts for core tables.
- Ownership relationships.
- Attachment references.
- API smoke responses.
- Migration state.
