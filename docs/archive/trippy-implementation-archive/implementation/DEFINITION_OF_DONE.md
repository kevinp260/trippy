# Definition of Done

A feature or screen is complete only when:

- It uses shared tokens and components.
- Existing functionality/data is preserved.
- Backend permissions and ownership are tested.
- Loading, empty, error, and unavailable-provider states exist.
- Desktop, tablet, and mobile layouts are verified.
- Keyboard and accessibility checks are completed.
- Playwright screenshots are captured.
- Documentation and decisions are updated.
- Docker environment remains reproducible.
- No real secrets or private data are committed.
- Rollback/legacy path remains valid until cutover.

A phase is complete only when its explicit gate in `PHASES.md` and `status/IMPLEMENTATION_STATUS.md` is satisfied.
