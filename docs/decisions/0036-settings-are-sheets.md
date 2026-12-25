# 0036 — Trip settings, people and the account open as sheets

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

A trip's name and dates, its people, and four parts of the account were pages of
their own. Each took the person away from the trip for one small thing, and
inviting somebody took three taps and a panel of explanation.

## Decision

- **Over the trip:** `?open=details` (name and dates, with the time zone,
  currency and notes behind one line) and `?open=people`. The people on the
  band open the second one directly.
- **An invite is one button**, Copy invite link. The link lets people look
  unless its owner turns on "Let them edit". Where the phone can share, there is
  a second button for that. When a browser refuses to copy, the link is shown.
- **The account is one page** of rows, each opening a sheet: name, password,
  reminders, photo size, data.
- The old addresses lead to the sheets.

## Alternatives

- Naming the trip and who invites on the invite page. It would tell anyone who
  holds the link, before they sign in, and needs a public endpoint. Left as a
  choice of its own.

## Consequences

- A save closes the sheet and says so. There is no page left to say it on.
- A link is made on the first press for each kind, not each time.
