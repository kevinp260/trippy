# Target Architecture

Adapt this target to the existing stack rather than replacing working layers unnecessarily.

## Core target

- Existing Django backend retained and extended through Django REST Framework or the project’s current API layer.
- Existing PostgreSQL retained; additive schema changes only.
- Next.js or the existing approved route-based frontend retained/introduced for V2.
- All app services containerized.
- Host Nginx only for staging/production ingress.
- Redis added only when needed for caching/background jobs.
- S3-compatible storage for photos, videos, tickets, and generated recap assets.
- Background worker such as Celery only when asynchronous media processing is implemented.

## Provider boundaries

Use adapters/interfaces rather than page-level provider calls:

- `PlaceSearchProvider`
- `MapDisplayProvider` where abstraction is useful
- `WeatherProvider`
- `ObjectStorageProvider`
- `MediaProcessingService`

Google Maps JavaScript rendering is inherently frontend-specific, but provider configuration and place normalization must remain centralized.

## Primary flows

### Globe flow

Trip data → general destination coordinates → MapLibre markers/arcs → user selects trip/destination → camera transition → Google 2D trip map.

### Place flow

Google Places autocomplete → selected Place ID/basic fields → normalized backend place record → trip association → marker on Google 2D map → external Google Maps directions URL.

### Media flow

User selects/captures media → selects saved or new place → backend issues signed upload → direct upload to S3 → backend finalizes metadata → media appears in location gallery → optional background recap generation.

### Current-trip flow

Existing trip/timeline/place/ticket data → backend aggregation → focused dashboard → next event/countdown/tickets/maps/reminders → external navigation.
