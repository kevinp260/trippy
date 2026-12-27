# 0002 — Next.js holds the tokens; Django serves only the API

- **Status:** Accepted
- **Date:** 2026-07-16

## Context

Trippy needs a web app now and possibly a native app later, both on the same
API. Tokens readable by page JavaScript are exposed to any script injection.
Rotating refresh tokens, with blacklisting, broke parallel page requests: two
requests could each try to refresh with the same token, and the second would
fail and sign the user out.

## Decision

- Django REST Framework serves `/api/v1/` with simplejwt: 15-minute access
  tokens and 30-day refresh tokens, rotated and blacklisted.
- The browser never calls Django. Next.js route handlers (`/api/auth/*`) sign
  in and out and keep both tokens in HttpOnly cookies. `/api/proxy/*` attaches
  the access token to every other call.
- The proxy shares in-flight refreshes, and briefly reuses a refresh result, so
  parallel requests don't revoke each other's session. Only a 401 confirmed by
  the backend ends a session.
- Django templates are used only for email. Django admin is internal.

## Alternatives

For the refresh race, recorded in the old log: disable rotation; expose tokens
to browser JavaScript. Both were rejected because they weaken the session
model. For the overall split: not recorded.

## Consequences

A native client can use bearer tokens directly against Django. Every new
frontend call goes through `lib/api/client.ts` and the proxy. A
`Sec-Fetch-Site` check (`lib/server/same-site.ts`) refuses cross-site writes, because
the browser attaches the cookies to them automatically.
