# 0010 — A password change keeps other sessions unless asked

- **Status:** Accepted
- **Date:** 2026-10-19

## Context

A password change used to revoke every session and push device. That signed
people out of their phone, and stopped its reminders, every time they changed
a password. Until then an access token already issued also kept working for up
to 15 minutes after a sign-out.

## Decision

- `POST /auth/password/` keeps other sessions and devices by default. The
  form has a "Sign out of all other devices" checkbox
  (`sign_out_everywhere`). When it is ticked, every refresh token is revoked
  and every push device except the current browser's is removed, and the
  browser making the change signs straight back in.
- A forgotten-password reset always signs out everywhere and removes all push
  devices, since it may be taking an account back.
- Signing out everywhere takes effect at once: `SessionCutoff` records the
  moment, and access tokens issued before it are refused.

## Alternatives

Not recorded.

## Consequences

kvn-notify's own device removal on password change is switched off, so this
choice is the only rule. Privacy Policy sections 3.6 and 9 describe it.
