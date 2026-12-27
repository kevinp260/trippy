# 0043 — Trippy sends counts to the owner's Appville town

- **Status:** Accepted
- **Date:** 2026-12-27

## Context

Appville is Kevin's own dashboard. It draws each of his apps as a neighbourhood
and needs to know how much happens in it, not who does it. ExpenShare and PetPal
have the same connector. Kevin asked for Trippy to be connected.

## Decision

- **Only counts leave Trippy:** requests per minute by method, route pattern,
  5xx and duration; sign-ups; active and total users; and the four events below.
  Never names, emails, IDs, IP addresses, real paths or anything from a trip.
- **Off by default.** It needs both `APPVILLE_URL` and `APPVILLE_KEY`, one key
  per environment. Tests always run with it off.
- **The events are new rows:**
  - `trip_created`: a trip.
  - `plan_added`: a plan, however many moments it puts on the timeline.
  - `memory_added`: a photo or video, when its upload is accepted.
  - `trip_joined`: someone who was not on a trip opens its invite. Joining
    again after being removed counts again.
- Everything counts after the commit, so a sign-up undone because its email
  could not be sent never counts. A sign-up counts before its email is verified.
- **A thread in the backend sends**, and a lease in the database lets one process
  send at a time.
- **`account_worker` deletes the hashes of active users after an hour.** The
  connector does it too, but only while it is switched on, and the Privacy Policy
  promises it either way.

## Alternatives

- Counting timeline items. A stay is two of them and an edit can add more, so
  the number would say little.
- A sender container of its own. One more in three stacks, for a small request
  every few seconds at most.
- Installing from the Appville repository. The server's build would need a key to
  a private repository, so the package is a wheel in `services/backend/vendor`.
- An analytics service. It would send people's data to somebody else.

## Consequences

- Four small tables are added (`appville` 0001): counts waiting to be sent, who
  may send, and for an hour a keyed hash of each active user, which never leaves
  the database except in its backups.
- If the hub is down, counts wait for up to 24 hours. Requests never wait for it.
- The container's own health check, every 15 seconds, counts as requests too.
- Many slow uploads at once can look like a traffic jam in the town.
- To turn it off, empty the two settings and recreate the backend.
