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

## Map and place environment controls

- `NEXT_PUBLIC_MAPLIBRE_STYLE_URL`: optional complete MapLibre style override.
- `NEXT_PUBLIC_MAPLIBRE_SATELLITE_TILES_URL`: raster tile template used by the default interactive globe. The isolated V2 environment uses EOX Sentinel-2 cloudless imagery with visible attribution.
- `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`: blank by default; must be browser-origin restricted before use.
- `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID`: blank by default; required with the key for Advanced Markers.
- `NEXT_PUBLIC_GOOGLE_MAPS_EXTERNAL_URL`: base URL used by the pure external navigation-link helper.
- `NEXT_PUBLIC_SHOW_LEGACY_TOOLS`: `0` by default; set to `1` only when an operator needs visible rollback links during parity testing.

The detailed Google map adapter does not mount unless both key and map ID are present. Google Places autocomplete mounts with the restricted key and requests only ID, display name, formatted address, location, and types after selection. MapLibre is unmounted before Google is initialized. Without credentials, Maps URL verification extracts only metadata embedded in the URL and the user confirms or completes the fields manually. Do not put provider secrets in committed env files.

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
