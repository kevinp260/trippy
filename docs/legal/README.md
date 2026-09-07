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

Two bracketed fields remain, both in the Terms and both questions for a lawyer:
**a liability cap** (§20), and **the courts and consumer-dispute procedure**
(§21). The Privacy Policy has none left.

Log retention and backup rotation were settled in September 2026 by building
what the periods describe — 30 days of logs, 14 days of backups. Neither is a
number that can be edited on its own: `config/backup/pg-backup.sh` and
`config/logrotate/` enforce them, and `docs/10-security-and-storage.md` explains
what is and is not covered.

Backups are stored in the media bucket under `backups/`, which is why section
6.2 of the Privacy Policy says the object-storage provider also holds a copy of
the database. Moving them elsewhere means changing that sentence.

Sections 1 and 17 of the Privacy Policy, and 1 and 23 of the Terms, now describe
the controller as an independent developer operating Trippy from Albania in open
beta, reachable at info@kvn.onl. That is accurate and it is what the operator
asked for. Note the residual exposure: GDPR Art. 13(1)(a) and the Albanian
equivalent ask for the controller's *identity* as well as contact details, and a
description is not a name. A working contact route and an honest account of who
is behind the service is a defensible position for a beta run by one person; it
is not a complete one, and naming a person or a company is what completes it.
