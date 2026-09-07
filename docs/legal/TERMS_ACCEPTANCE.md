# Agreeing to the Terms, and being asked again

Until September 2026 signing up recorded agreement to nothing. There was no
checkbox and no stored version, so agreement could not be shown and nobody could
be asked to accept a new edition — everyone or no one. The registration form
linked the documents rather than claiming agreement, because the sentence "by
continuing you agree" would have asserted a fact the database could not support.

This is what replaced that.

## Where a version comes from

`settings.LEGAL_DOCUMENTS` names each document and the version of it in force:

```python
LEGAL_DOCUMENTS = {
    "terms":   {"label": ..., "version": "2026-09-07", "path": "/terms",   "blocking": True},
    "privacy": {"label": ..., "version": "2026-09-08", "path": "/privacy", "blocking": False},
}
```

The two drift apart, which is normal: each moves only when its own document
is edited.

A constant, not an environment variable. A version identifies one exact wording,
and a deployment able to set it independently of the text could record that
somebody agreed to something nobody can produce. It is bumped by hand in the
same commit that edits the Markdown under `services/frontend/content/legal/`,
which `AGENTS.md` requires.

Bumping a version is what asks everybody to accept again, so bump it for a
change of substance and not for a typo. Interrupting every user teaches them to
click through without reading, which is the thing acceptance exists to prevent.

## What is stored

`LegalAcceptance` — one row per person per document per version, with the source
(`registration`, `google`, `update`) and a timestamp. A log rather than two
columns on the user: two columns answer "what are they on now", which is all the
app needs, but a log also answers "what did they agree to, and when", which is
the question asked when somebody disputes a term. The superseded rows are kept.

A unique constraint on `(user, document, version)` makes accepting twice the
same acceptance rather than a second one, so a double submit is a no-op.

The rows cascade with the user. An erased account takes its record of agreement
with it, which is the right way round: the proof exists to defend a
relationship, and there is none left to defend.

## Who is asked, and when

**Registering with a password.** A required `accept_terms` field on
`POST /auth/register/`, backed by a tick on the form. Required rather than
defaulted — a request that never mentions the Terms is exactly the account
nobody can show agreement for. One tick records both documents: the Terms are
agreed to, the Privacy Policy is acknowledged as read.

**Signing in with Google.** No form exists to put a tick on, and interrupting a
one-tap sign-in with one is a real cost. So a new Google account is created as
before and meets the acceptance screen on its first page. The screen is needed
anyway for version bumps, so this costs nothing extra.

**An account that predates all this.** Asked once, on its next visit. The
migration deliberately carries no data migration: every account that existed
registered without being asked, so there is nothing true to backfill, and
writing rows would manufacture the very agreement whose absence is the point.

**A new edition.** Everybody is asked again, and the screen says the document
has changed rather than showing it as if for the first time. The backend
computes that (`seen_before`); the client cannot tell.

## Blocking versus telling

The Terms block. The Privacy Policy does not.

A privacy policy describes what Trippy does. It is not a bargain, so asking
someone to "accept" it misdescribes it — and implies a consent Trippy does not
rely on, which is the mistake `AGENTS.md` and section 14 of the Terms both warn
against. An updated policy appears as a strip above the page; acknowledging it
records that it was shown, which is what stops it coming back.

## The gate

In `AccountStateJWTAuthentication`, not a permission class: twenty-seven views
set their own `permission_classes` and would silently drop a global one.

Whatever is outstanding, an account can always reach `auth-me`, `auth-logout`,
`auth-refresh`, `account-legal`, and the deletion and export routes. Agreeing to
a new contract is never the price of leaving, and nobody is locked away from
their own data by a document they have not accepted.

Deletion is checked before acceptance and wins: somebody on their way out is not
asked to sign anything on the way.

## One thing to know before changing this

Every page renders `AuthGuard` from inside itself, so the page under the
acceptance screen has already mounted and already had its own request refused.
Letting React swap the screen out reveals that page's stale error and a "Try
again" button. `LegalGate` therefore reloads rather than transitioning, and
`AccountScheduled` does the same after a restore, for the same reason.

## Related

- `services/backend/apps/accounts/legal.py` — the bookkeeping.
- `services/backend/apps/accounts/test_legal.py` — the cases, including the ones
  where the gate must *not* fire.
- `services/frontend/content/legal/TERMS_OF_SERVICE.md` §1 and §22.
