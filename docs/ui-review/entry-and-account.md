# Landing, invites and account

## 1. An invited person who creates an account loses the invite · Must fix

**Code** (`app/share/[token]/page.tsx`). "Log in" carries `?next=/share/<token>`. "Create account"
links to plain `/register`, so after signing up a new person lands on the globe with no trip, although
the page promises "we'll finish the join step right after". The register page already understands
`next`, so the fix is one link. Links expire after 24 hours, so this person may not get a second try.

**Seen.** The page also uses the old styles: a bright blue button, a mint label and another
typeface. It is the first Trippy screen many people will see, and it does not say whose trip it is.

**Fix:** carry `next`, use the current look, and name the trip and who invited you (the last part
needs a small public endpoint, so it is a choice of its own).

## 2. "Changing it signs out other devices" is not true · Must fix

**Code** (`components/trippy/profile.tsx`, line 54). ADR 0010 made that a tick box, off by
default. The Password page is right, the line that leads to it is not.

## 3. Sharing takes a page of explanation · Should fix

**Seen, phone.** A paragraph, a role menu, Copy invite, a list with a Refresh button, and an "Access
model" panel explaining the three roles. Inviting takes three taps from the trip.

**Fix:** tap the people on the trip header: who is on it, and one Copy invite link button, view only
unless changed.

## 4. Four account pages for four small things · Nice to have

Personal details, Password, Reminders and Your data can be one page. On a phone Profile is a tab of
its own. It is rarely needed and can be a picture in the corner.

## 5. Words from building the app are on screen · Should fix

**Code and seen:** "without leaving the upgraded trip workspace" (sharing), "Timeline editor",
"Planning defaults", "Booking plan", "Timeline guide", "Core details", "Timeline context", "generated
moments". Nearly every panel has a small capital label above a heading that says the same.

**Fix:** plain words, one heading per thing, no labels above headings.
