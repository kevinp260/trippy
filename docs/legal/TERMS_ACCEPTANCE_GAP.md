# Nobody has agreed to the Terms

## What is missing

Signing up does not record agreement to anything. There is no checkbox, and no
column anywhere storing which version of the Terms a person saw or when they
saw it. `RegisterSerializer` takes a username, email, password and name, and
that is all it takes.

The same is true of Google Sign-In, which creates accounts with no form at all —
`create_user_for_google` makes the account straight from the verified Google
identity.

So today the honest statement is: people can read the Terms, and nothing claims
they accepted them.

## Why it matters

**You cannot prove agreement.** If someone disputes a term, there is no record
that they were shown it, let alone accepted it. Whether that matters depends on
what you ever need to enforce, but it is the ordinary reason products store it.

**You cannot re-ask.** Terms change. Without a stored version you cannot tell
who is on the old one, so you cannot show a "these have changed, please accept"
prompt to the right people. Everyone, or nobody.

**Writing "by continuing you agree" would be worse than saying nothing.** That
sentence asserts a fact the database cannot support, and it takes about a minute
to disprove. This is why the registration form links the Terms and the Privacy
Policy rather than claiming agreement:

> Read the [Terms of Service](/terms) and [Privacy Policy](/privacy).

## What a fix looks like

Small, and additive:

- A checkbox on the registration form that must be ticked to submit, and an
  equivalent step for Google Sign-In, which currently has no form to put one on.
  This is the part that needs a real product decision: interrupting a one-tap
  Google sign-up with a consent step is a genuine cost.
- Two nullable columns recorded at signup — the Terms version shown, and when it
  was accepted. Nullable, so existing accounts stay valid rather than being
  retroactively marked as having agreed to something they never saw.
- A constant for the current Terms version, bumped when the document changes
  materially, so "who is on the old version" is answerable.
- Optionally the same for the Privacy Policy version shown. Note this is
  *acknowledgement*, not consent: a privacy notice is information, and treating
  it as blanket consent to all processing is the mistake the rules in
  `AGENTS.md` and section 14 of the Terms both warn against.

## Related

- `docs/legal/TRIPPY_LEGAL_PAGES_AND_ACCOUNT_DELETION_AGENT_INSTRUCTIONS.md`
  — the brief that asked for this gap to be recorded rather than papered over.
- `services/frontend/content/legal/TERMS_OF_SERVICE.md` — the document nobody
  has accepted.
