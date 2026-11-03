# 0007 — Weather comes through the backend and is never stored

- **Status:** Accepted
- **Date:** 2026-07-16

## Context

Today shows current conditions. Weather is derived data: it is not part of a
trip, and showing made-up conditions would be worse than showing none.

## Decision

- `apps/trips/services/weather.py` calls Open-Meteo from Django. The provider
  URL and attribution come from env vars.
- Results are cached for `WEATHER_CACHE_SECONDS`, using Redis when `REDIS_URL`
  is set and per-process memory otherwise. They are never written to the
  database.
- A missing location or a provider error returns an explicit `no_location` or
  `provider_error` state, never synthesised conditions.

## Alternatives

From the old log:
- Fetch Open-Meteo from the browser.
- Store observations in the database.

## Consequences

One contract for every client, and provider calls are limited. No Redis
service is deployed today, so each backend process has its own cache. That is
acceptable at current traffic.
