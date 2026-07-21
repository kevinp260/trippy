# Maps, Places, Traffic, Navigation, and Weather

## Approved mapping stack

### MapLibre GL JS

Use for:

- Main stylized globe.
- General trip destination markers.
- Curved trip arcs.
- Rotation, tilt, zoom, and camera animation.
- Initial globe-to-region transition.

### Google Maps JavaScript API

Use for:

- Detailed top-down two-dimensional map after trip/destination selection.
- Markers for locations belonging to the selected trip.
- Optional user-controlled traffic layer.
- Optional transit layer where useful.

Do not use Google Immersive Maps or Street View for the V2 scope.

### Google Places API

Use as the primary detailed place search because freshness and POI coverage matter for airports, stations, hotels, and venues. Use autocomplete sessions correctly and request only required fields.

General city/country coordinates for globe markers may come from existing data, a simple open geocoder, or user-confirmed coordinates. Do not mix Google Places content onto the MapLibre globe in a way that violates provider display terms.

### Navigation

Do not integrate Google Routes API initially. Generate external Google Maps URLs using origin/destination and optional travel mode. Google Maps handles live traffic, transit schedules, route choice, and turn-by-turn navigation outside Trippy.

Inside Trippy, connecting lines represent itinerary sequence, not road-accurate routes.

### Traffic

The Google Traffic Layer may be shown on the Google 2D map. Do not treat it as queryable or cacheable traffic data. Without Routes API, do not claim traffic-aware ETAs or “leave now” calculations.

Use user-defined travel buffers for reminders when needed.

## Weather

Use Open-Meteo behind a `WeatherProvider` and Redis/cache abstraction. Cache globally by rounded coordinates or geohash, endpoint, units, and forecast window. Do not key solely by typed city name.

Suggested practical TTLs, subject to provider terms and product needs:

- Current conditions: 15–30 minutes.
- Hourly forecast: 30–60 minutes.
- Daily forecast: 6–12 hours.
- Alerts: short TTL appropriate to source.

Include required attribution. Reassess licensing before monetization, advertising, subscriptions, or operating Trippy as a commercial product.

## Cost controls

- Lazy-load maps and globe.
- Do not mount hidden Google maps.
- Start autocomplete after a minimum query length.
- Debounce and cancel stale requests.
- Use session tokens.
- Restrict search geographically when context is known.
- Request only required Place Details fields.
- Use separate restricted API keys per environment.
- Set Cloud budgets, alerts, and quotas.
