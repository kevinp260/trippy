# Legal sources

The canonical Privacy Policy and Terms of Service live in
**`services/frontend/content/legal/`**, not here.

They moved because `/privacy` and `/terms` render them directly, and the
frontend's build context is `services/frontend` — `docs/` is outside it in both
the dev bind mount and the production image, so a copy here could not be the one
the app serves. One authoritative version matters more than which directory it
sits in, and the served file is the one that has to be right.

What stays here:

- `ACCOUNT_DELETION_PLAN.md` — the design behind account deletion.
- `TRIPPY_LEGAL_PAGES_AND_ACCOUNT_DELETION_AGENT_INSTRUCTIONS.md` — the brief.
