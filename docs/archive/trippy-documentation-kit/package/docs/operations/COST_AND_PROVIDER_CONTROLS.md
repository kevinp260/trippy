# Cost and Provider Controls

## Paid Google scope

Initial scope permits:

- Google Maps JavaScript API for detailed 2D trip maps.
- Google Places API for autocomplete and selected place details.
- Traffic Layer within the Google 2D map.

Initial scope excludes:

- Google Routes API.
- Immersive Maps.
- Street View.
- Navigation SDK.

## Controls before enabling billing

- Separate local/staging/production projects or keys where practical.
- API restrictions and origin restrictions.
- Monthly budgets and alerts.
- Per-API quotas.
- Autocomplete debounce, minimum length, cancellation, session tokens, and geographic bias.
- Minimal field masks/details fields.
- Lazy map loading and no hidden map mounts.
- Usage telemetry that does not expose private user data.

## Provider resilience

- Map failure: list and external links remain usable.
- Places failure: manual/custom place path remains usable.
- Weather failure: omit or show stale timestamped data within policy.
- Object-storage failure: preserve pending upload state and allow retry.

## Review points

Reassess provider costs and terms before:

- Public launch.
- Significant user growth.
- Monetization or ads.
- Adding provider-derived data caching.
- Adding routes, traffic-aware ETA, or commercial weather usage.
