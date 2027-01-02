# Decisions

One file per decision, numbered. A record that changes an earlier one
supersedes it: add a new record and mark the old one `Superseded by NNNN`. Do
not rewrite the old record. Under **Alternatives**, write "Not recorded"
rather than inventing options nobody weighed.

Records 0002–0014 were backfilled on 2026-11-03 from the archived
implementation log, the docs and the commits. Their dates are when the
decision was made.

| # | Decision | Date |
|---|---|---|
| 0001 | [Decisions live in the repo](0001-decisions-live-in-the-repo.md) | 2026-11-03 |
| 0002 | [Next.js holds the tokens; Django serves only the API](0002-nextjs-holds-the-tokens.md) | 2026-07-16 |
| 0003 | [Globe is home; one route tree](0003-globe-home-no-versioned-routes.md) | 2026-07-21 |
| 0004 | [Places belong to the trip owner; the timeline is where they are made](0004-places-belong-to-the-owner-timeline-first.md) | 2026-07-20 |
| 0005 | [Merge custom places only when certain](0005-merge-custom-places-only-when-certain.md) | 2026-07-17 |
| 0006 | [Map providers stay separate and optional](0006-map-providers-stay-separate.md) | 2026-07-16 |
| 0007 | [Weather comes through the backend and is never stored](0007-weather-through-the-backend.md) | 2026-07-16 |
| 0008 | [Media is private and belongs to the trip](0008-media-is-private-and-belongs-to-the-trip.md) | 2026-07-16 |
| 0009 | [Reminders are delivered through kvn-notify](0009-reminders-through-kvn-notify.md) | 2026-10-19 |
| 0010 | [A password change keeps other sessions unless asked](0010-password-change-keeps-sessions.md) | 2026-10-19 |
| 0011 | [Account deletion hands shared trips to an editor](0011-account-deletion-hands-on-shared-trips.md) | 2026-09-07 |
| 0012 | [The Terms block; the Privacy Policy informs](0012-terms-block-privacy-informs.md) | 2026-09-07 |
| 0013 | [Retention periods are enforced by config in this repo](0013-retention-is-enforced-by-config.md) | 2026-09-08 |
| 0014 | [A native mobile app is deferred](0014-native-mobile-app-deferred.md) | 2026-08-31 |
| 0015 | [Pull requests go into main](0015-prs-go-into-main.md) | 2026-11-03 |
| 0016 | [Today shows the stay you are in and only near alerts](0016-today-shows-the-stay-and-near-alerts.md) | 2026-11-03 |
| 0017 | [Dates and times follow the browser's locale; trip status is local](0017-dates-follow-the-browser-locale.md) | 2026-11-03 |
| 0018 | [A travel plan is titled by its legs](0018-travel-plans-are-titled-by-their-legs.md) | 2026-11-03 |
| 0019 | [More visual cues, within a fixed vocabulary](0019-visual-cues-fixed-vocabulary.md) | 2026-11-06 |
| 0020 | [Trip mode: the next thing you need, first](0020-trip-mode-next-thing-first.md) | 2026-11-06 |
| 0021 | [The add form starts from the type, and a date can come without a time](0021-add-form-type-first-date-without-time.md) | 2026-11-06 |
| 0022 | [The item page leads with one "At a glance" card](0022-item-page-at-a-glance.md) | 2026-11-06 |
| 0023 | [One search across trips and the bookings inside them](0023-search-inside-bookings.md) | 2026-11-06 |
| 0024 | [The trip in progress and the next one work offline](0024-offline-current-and-next-trip.md) | 2026-11-06 |
| 0025 | [Page titles are set at weight 700](0025-page-titles-at-700.md) | 2026-11-06 |
| 0026 | [Memories are dated from the file, placed from the timeline, and stored without location](0026-memories-dates-places-no-location.md) | 2026-11-07 |
| 0027 | [Now first: Trippy opens on the trip that matters](0027-now-first.md) | 2026-12-25 |
| 0028 | [One component library, and the old one is gone](0028-one-component-library.md) | 2026-12-25 |
| 0029 | [Today and the trip are one plan screen](0029-one-plan-screen.md) | 2026-12-25 |
| 0030 | [A plan item opens over its trip](0030-items-open-over-the-trip.md) | 2026-12-25 |
| 0031 | [Now, Trips, Add, Memories, Find](0031-now-trips-add-memories-find.md) | 2026-12-25 |
| 0032 | [Adding is one sheet, and starts with a line](0032-add-in-one-line.md) | 2026-12-25 |
| 0033 | [Find starts with the coming tickets](0033-find-starts-with-tickets.md) | 2026-12-25 |
| 0034 | [A trip looks different before and after it](0034-before-and-after-a-trip.md) | 2026-12-25 |
| 0035 | [Memories shows photos, and uploads without asking](0035-memories-are-photos-first.md) | 2026-12-25 |
| 0036 | [Trip settings, people and the account open as sheets](0036-settings-are-sheets.md) | 2026-12-25 |
| 0037 | [The dark theme follows the device](0037-dark-follows-the-device.md) | 2026-12-25 |
| 0038 | [Each trip shows its own coast, and the globe opens to the full screen](0038-each-trip-shows-its-own-coast.md) | 2026-12-25 |
| 0039 | [Photos and videos never hold up the rest of the app](0039-media-never-holds-the-app.md) | 2026-12-26 |
| 0040 | [Waiting has the shape of what is coming](0040-waiting-has-the-shape-of-the-page.md) | 2026-12-26 |
| 0041 | [A grid shows small copies, and the file stays as it was](0041-small-copies-of-photos.md) | 2026-12-26 |
| 0042 | [A warning is worth reading](0042-a-warning-is-worth-reading.md) | 2026-12-26 |
| 0043 | [Trippy sends counts to the owner's Appville town](0043-counts-for-the-owners-town.md) | 2026-12-27 |
| 0044 | [People can pick a trip's cover](0044-people-pick-the-cover.md) | 2027-01-02 |

## Template

```md
# NNNN — Title

- **Status:** Accepted | Superseded by NNNN
- **Date:** YYYY-MM-DD

## Context

## Decision

## Alternatives

## Consequences
```
