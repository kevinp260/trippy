# Legal sources

The canonical Privacy Policy and Terms of Service live in
**`services/frontend/content/legal/`**, not here.

They moved because `/privacy` and `/terms` render them directly, and the
frontend's build context is `services/frontend` — `docs/` is outside it in both
the dev bind mount and the production image, so a copy here could not be the one
the app serves. One authoritative version matters more than which directory it
sits in, and the served file is the one that has to be right.

A document's version lives in `settings.LEGAL_DOCUMENTS` and must be bumped in
the same commit that changes its wording — that is what asks people to accept
the new edition. `TERMS_ACCEPTANCE.md` explains the mechanism; `AGENTS.md` has
the rules.

What stays here:

- `ACCOUNT_DELETION_PLAN.md` — the design behind account deletion.
- `TERMS_ACCEPTANCE.md` — how agreement is recorded and re-asked for.
- `TRIPPY_LEGAL_PAGES_AND_ACCOUNT_DELETION_AGENT_INSTRUCTIONS.md` — the brief.

## What is still outstanding

Four bracketed fields remain in the published documents, and each needs a fact
nobody in this repository has:

- **Production log retention** and **backup rotation** (Privacy Policy §12).
  Operational, not editorial: set the infrastructure to a definite period, then
  write that period down. Until then the policy cannot honestly state how long
  deleted data survives in backups.
- **A liability cap** (Terms §20) and **courts and consumer-dispute procedure**
  (Terms §21). Both are questions for a lawyer.

Sections 1 and 17 of the Privacy Policy, and 1 and 23 of the Terms, now describe
the controller as an independent developer operating Trippy from Albania in open
beta, reachable at info@kvn.onl. That is accurate and it is what the operator
asked for. Note the residual exposure: GDPR Art. 13(1)(a) and the Albanian
equivalent ask for the controller's *identity* as well as contact details, and a
description is not a name. A working contact route and an honest account of who
is behind the service is a defensible position for a beta run by one person; it
is not a complete one, and naming a person or a company is what completes it.
