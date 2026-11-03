# 0012 — The Terms block; the Privacy Policy informs

- **Status:** Accepted
- **Date:** 2026-09-07

## Context

Trippy needs a record of who agreed to which Terms, and must ask again when
the Terms change. A privacy policy describes what the app does. It is not
something a person agrees to.

## Decision

- Both documents are versioned in `settings.LEGAL_DOCUMENTS`, and agreement
  is recorded against that version.
- An unaccepted version of the Terms blocks the app until it is accepted. An
  updated Privacy Policy is shown as a notice, and acknowledging it dismisses
  it.
- The account routes (profile, sign-out, export and deletion) are never
  blocked. Deletion is checked first and takes priority.
- Registration requires `accept_terms: true`. Acceptance rows are never
  backfilled.
- A version is bumped only for a change of substance, and never without
  editing the text.

## Alternatives

Not recorded.

## Consequences

Every wording change goes in the same PR as its version bump. The mechanism
is in `docs/legal/TERMS_ACCEPTANCE.md`, and the rules are in
`docs/legal/README.md`.
