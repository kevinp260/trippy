# Personal data, legal pages and account deletion

Read this before changing anything that touches what Trippy collects, shares or
stores, how long it keeps it, notifications, map or other providers,
authentication, analytics, billing or account deletion. These rules carry the
same weight as `AGENTS.md`; they live here so that work which does not touch
them does not have to load them.

## Where things are

- **Privacy Policy and Terms of Service:** `services/frontend/content/legal/`.
  `/privacy` and `/terms` render these files directly. They are kept under the
  frontend because `docs/` is outside the frontend's build context, so a copy
  here could not be the one the app serves.
- **Document versions:** `settings.LEGAL_DOCUMENTS` in
  `services/backend/config/settings/base.py`.
- **How agreement is recorded and asked for again:** `TERMS_ACCEPTANCE.md`.
- **Account deletion design:** `ACCOUNT_DELETION_PLAN.md`. The impact
  calculation, the four cases and the place and media transfer rules are
  implemented in `apps/accounts/deletion.py` and `transfer.py`.
- **Retention:**
  - logs: `config/logrotate/`
  - backups: `config/backup/pg-backup.sh`
  - deleted-media versions: `config/s3/`

  `docs/operations/security-and-storage.md` explains what each one covers.

## Rules

- Public Privacy Policy and Terms of Service pages must remain accessible without authentication.
- Legal pages must describe actual application behavior and configured providers; never invent controller identity, retention periods, hosting regions, subprocessors, or transfer mechanisms.
- Treat privacy-copy changes as product changes: when data collection, sharing, storage, map/provider integrations, authentication, notifications, analytics, advertising, billing, or retention behavior changes, review the Privacy Policy and Terms.
- A change that makes either document wrong is not finished until the document is right. In the same change, edit the Markdown in `services/frontend/content/legal/`, bump that document's `version` in `settings.LEGAL_DOCUMENTS` and its "Last updated" line to match, and say in the commit message what behavior moved and which section now describes it.
- The version in `settings.LEGAL_DOCUMENTS` is what acceptance is recorded against, so bumping it is what asks people to accept again. Never edit the wording without bumping it — that leaves everyone holding an acceptance of text they were never shown. Never bump it without editing the wording either: it interrupts every user to re-agree to a document that did not change.
- Bump a version for a change of substance, not for a typo or a reformat. Interrupting every user teaches them to click through without reading, which is the thing acceptance exists to avoid.
- The Terms block until accepted; the Privacy Policy is shown as a notice. Do not make the Privacy Policy blocking: it is a description of what Trippy does, not a bargain, and asking people to "accept" it both misdescribes it and implies a consent Trippy does not rely on.
- Whatever the acceptance state, an account can always read its own profile, export its data, delete itself and sign out. Never put those behind an acceptance.
- Do not backfill acceptance rows, and do not default `accept_terms` to true. A record that somebody agreed when nobody asked them is worse than no record.
- Legal documents may state only what the code actually does. Before writing a claim about deletion timing, sharing, retention or providers, read the code that implements it.
- Google Maps/Places integrations must keep the required Google terms/privacy references and attribution behavior.
- Do not describe the Privacy Policy as blanket user consent. Consent must be requested separately when a feature legally depends on consent.
- Account deletion must never be implemented as a bare `User.delete()` call.
- Before deleting an account, calculate impact on owned private trips, owned shared trips, memberships, places, timeline data, attachments, media, reminders, push subscriptions, auth/social records, caches, and physical stored files.
- Shared-trip ownership transfer must preserve referential integrity, including user-owned `Place` records and media ownership.
- A trip that more than one person can edit is a shared workspace, not one person's property. When an owner deletes their account it passes to one of the existing editors and keeps its content, including media contributed by the departing user. Readers do not count towards this; a trip shared only with readers is deleted like a private one.
- That rule only holds because the Terms state it as a condition of collaborating. If the Terms stop saying so, the behaviour must change with them.
- Outside a shared trip, do not transfer a user's personal media to another account. Deletion is the default.
- Do not guess historical creator/uploader attribution. Add nullable attribution fields prospectively if required.
- Database deletion is not complete while applicable personal files remain in active object/local storage.
- Retention periods stated in the legal pages must be enforced by something in this repository, not by intention. Log retention lives in `config/logrotate/`, backup rotation in `config/backup/pg-backup.sh`; change either number and the Privacy Policy section 9 changes in the same commit, with its version bumped.
- Offline copies on the device (Privacy Policy sections 9 and 13) are limited to 30 days after the last sync by `OFFLINE_MAX_AGE_MS` in both `services/frontend/lib/offline.ts` and `public/sw.js`, and are cleared on sign-out, a 401, scheduled deletion, and a 403/404 for the trip. Change the scope, the period or a clearing rule and both sections change in the same commit, with the version bumped. See `docs/decisions/0024-offline-current-and-next-trip.md`.
- Location in uploaded photos and videos is never read, and is blanked before storing (`apps/attachments/location.py`, Privacy Policy 3.4). A new media format, or a path that stores media without going through `MediaAssetSerializer.create`, must strip it too, or 3.4 changes in the same commit. The smaller copies (`apps/attachments/copies.py`) carry no metadata at all.
- Backups are pruned strictly by age even when a dump has failed. Do not add a rule that keeps the last backup alive indefinitely: it would hold personal data past the period the policy promises.
- Database backups share the media bucket under a `backups/` prefix. `AWS_LOCATION` must stay set, or the application's own storage covers that prefix too; keep the backup job's credentials separate from the application's where possible. Never let a failed encrypted upload retry unencrypted.
- Backups are deleted by version id, so a bucket with versioning enabled cannot leave a dump behind a delete marker past its retention period. Keep it that way.
- Media a user deleted is not kept. The bucket keeps versions (`config/s3/`) only so a leaked key or a mistaken mass delete can be undone, and a 14-day noncurrent expiration is what stops that becoming an archive of things people asked us to erase — retained versions are retained personal data. Never enable versioning on a prefix without a bounded expiration, and never lengthen it without changing Privacy Policy section 9. Versioning does not protect against the provider; only a copy elsewhere does.
- Account deletion implementation is a separate task from publishing legal pages unless the user explicitly combines the scopes.

## What is still outstanding

Two bracketed fields remain, both in the Terms and both questions for a lawyer:
**a liability cap** (§20), and **the courts and consumer-dispute procedure**
(§21). The Privacy Policy has none left.

Log retention and backup rotation were settled in September 2026 by building
what the periods describe — 30 days of logs, 14 days of backups. Neither is a
number that can be edited on its own: `config/backup/pg-backup.sh` and
`config/logrotate/` enforce them, and `docs/operations/security-and-storage.md` explains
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
