# 0016 — Today shows the stay you are in and only near alerts

- **Status:** Accepted; the page layout is superseded by 0029
- **Date:** 2026-11-03

## Context

Today said things that were not true (issue #11):

- "Not scheduled" for lodging on every night of a stay except check-in and
  check-out day, because it only looked for a hotel item dated today.
- Alerts for the whole trip, so a missing place on the last evening sat on the
  first morning.
- An empty day ("No timed action ahead") for a trip that had not started.

## Decision

- **Lodging.** `find_current_lodging` (`apps/timeline/services/today.py`)
  pairs each stay's check-in and check-out and picks the stay whose dates cover
  the day, in the trip's zone. The dashboard returns its check-in item as
  `current_lodging` and `current_lodging_check_out_at`.
  - A stay with no check-out time counts on its check-in day only.
  - On a changeover day the stay checked **into** wins, since that is where the
    night is spent.
  - A hotel item with no plan (older data) still counts on its own date.
- **Alerts.** The dashboard's `alerts` hold missing details and tight gaps for
  items on the day shown and the next (`TODAY_ALERT_WINDOW_DAYS = 2`). Items
  with no date belong to no day, so they are not in it. `summary` is unchanged
  and still covers the whole trip.
- **Before a trip.** When the chosen trip is Upcoming, Today asks the dashboard
  for the trip's start date and shows a countdown ("Rome in 12 days"), the first
  day's plan and the first night's stay. "Still missing" then lists the whole
  trip's missing details, because nothing is "today" yet.

## Alternatives

Not recorded.

## Consequences

- An undated item never shows in Today's alerts during a trip; it shows on the
  trip page and in "Still missing" before the trip.
- Changing the window is one constant in `apps/trips/serializers.py`.
