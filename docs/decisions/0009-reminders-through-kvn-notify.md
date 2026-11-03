# 0009 — Reminders are delivered through kvn-notify

- **Status:** Accepted
- **Date:** 2026-10-19

## Context

Trippy had its own Web Push code: devices, VAPID keys and a reminders switch.
Several of Kevin's apps were moving to the shared kvn-notify package so that
notifications work one way everywhere.

## Decision

- Trippy still decides when a reminder is due. `ItemReminder` and
  `reminder_worker` stay. The worker hands due reminders to kvn-notify as the
  `trip.item_reminder` type, push only.
- `notify_worker` delivers them and retries while a push service is down.
  Reminders more than `REMINDER_MAX_LATENESS_SECONDS` late are dropped.
- kvn-notify's own routes are mounted at `/api/v1/notify/` and reached through
  the Next.js proxy. The browser side uses `kvn-notify-web`.
- Existing devices and "reminders off" choices were copied across by migration.
  The old tables were dropped once the copy was confirmed. The app uses
  kvn-notify 1.0 from PyPI and kvn-notify-web 1.0 from npm.

## Alternatives

Not recorded.

## Consequences

Sent notifications are kept for 90 days (`KVN_NOTIFY["DELIVERY_RETENTION_DAYS"]`),
and Privacy Policy section 9 says so. There is no in-app notification list.
