# 0014 — A native mobile app is deferred

- **Status:** Accepted
- **Date:** 2026-08-31

## Context

A mobile app was investigated. A Capacitor wrapper around the web app was
built as a spike, and it surfaced problems that came from a web app pretending
to be native. A React Native + Expo app was then scoped and costed.

## Decision

- No mobile app for now. The responsive web app, an installable PWA with push
  reminders, serves phones.
- If an app is built, it will be React Native + Expo, as a separate app in
  `services/mobile` on the same API, with non-UI code in a shared package.
  This supersedes the Capacitor direction.

## Alternatives

- Capacitor wrapper (spiked, then superseded).
- React Native + Expo (scoped).

See `docs/mobile/`.

## Consequences

Revisit when there are enough users to justify maintaining a second app. The
measurements in `docs/mobile/react-native-scope.md` will have drifted by
then.
