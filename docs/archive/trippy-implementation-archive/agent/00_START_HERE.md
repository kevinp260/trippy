# Trippy V2 — Agent Entry Protocol

This file is the authoritative starting point after the root `AGENTS.md`.

## Product identity

- User-facing product name: **Trippy**.
- The supplied concept images contain the older wordmark “Tripline”; treat that text as obsolete.
- Do not rename existing packages, repositories, Docker services, databases, domains, or internal identifiers merely to match the display brand. Discover current naming and change only what is required.

## Mission

Upgrade the existing application rather than rewrite it. Preserve working backend behavior and current data structures, replace the UI incrementally, and add only the missing data and services required for:

- A stylized interactive globe showing trips and general destinations.
- A transition to a polished Google two-dimensional map for a selected trip.
- Google Places search/autocomplete for structured places.
- External Google Maps navigation rather than internal routing.
- Location-linked photos and videos in S3-compatible storage.
- Trip recap capability.
- A focused current-trip dashboard.
- Responsive desktop, tablet, and mobile interfaces.

## Mandatory execution order

Read and follow these documents in order:

1. `agent/01_EXECUTION_AND_SAFETY.md`
2. `agent/02_DISCOVERY_CHECKLIST.md`
3. `agent/03_AUTONOMOUS_DECISIONS.md`
4. `migration/01_ISOLATION_AND_DATA_PRESERVATION.md`
5. `migration/02_CURRENT_SYSTEM_INVENTORY.md`
6. `migration/03_DATABASE_EVOLUTION.md`
7. `migration/04_API_AND_FRONTEND_MIGRATION.md`
8. `architecture/TARGET_ARCHITECTURE.md`
9. `architecture/MAPS_PLACES_WEATHER.md`
10. `architecture/MEDIA_AND_RECAP.md`
11. `design/REFERENCE_IMAGE_INDEX.md`
12. `design/BRANDBOOK.md`
13. `design/DESIGN_TOKENS.md`
14. `design/COMPONENT_CATALOG.md`
15. `design/SCREEN_SPECS.md`
16. `design/MAP_VISUAL_SPEC.md`
17. `design/RESPONSIVE_MOTION_ACCESSIBILITY.md`
18. `testing/TEST_STRATEGY.md`
19. `testing/VISUAL_ACCEPTANCE.md`
20. `security/SECURITY_AND_PRIVACY.md`
21. `operations/COST_AND_PROVIDER_CONTROLS.md`
22. `implementation/PHASES.md`
23. `implementation/DEFINITION_OF_DONE.md`

## Files the agent must maintain

Resolve discovered values and progress in:

- `decisions/RESOLVED_VALUES.md`
- `decisions/DECISION_LOG.md`
- `status/IMPLEMENTATION_STATUS.md`

Do not leave critical choices only in chat or terminal output.

## Phase 0 restriction

Until Phase 0 is complete, do not:

- Implement feature code.
- Generate or apply database migrations.
- Replace existing screens.
- Enable paid Google services.
- Point new services at production or the current shared development database.
- Rename current services or repositories.

Phase 0 may add documentation, local isolation configuration, safe scripts, and non-production environment scaffolding required to create an isolated copy.

## Phase 0 completion gate

Phase 0 is complete only when all of the following exist and are accurate:

- Current backend/model inventory.
- Current API inventory.
- Current frontend inventory.
- Existing Docker/deployment inventory.
- Database gap analysis without migrations.
- Resolved isolation choices and non-conflicting names/ports.
- A verified database/media preservation method.
- A phased implementation plan adapted to this repository.
- The current application still runs unchanged.
- The isolated V2 environment either runs with cloned/sanitized data or has a documented blocker that cannot be resolved locally.

After meeting the gate, continue with the design-system phase unless the user explicitly limits the task.
