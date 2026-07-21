# Screen Specifications

## Globe dashboard

Purpose: provide a visual history/overview of trips and direct access to upcoming or selected trips.

Required hierarchy:

1. Globe hero with destination markers/arcs.
2. Page heading and concise context.
3. Upcoming/current trip.
4. Minimal summary statistics.
5. Compact trip list.

Avoid overcrowding the globe with labels. Selection must dim unrelated trips.

## Trip detail/timeline

Required:

- Trip title, dates, status, and destinations.
- Ordered timeline.
- “Be there at” distinction from event start time.
- Calculated free-time/tight-gap indicators.
- Ticket/map actions.
- Structured place search.
- Selected trip places.
- Compact trip map.

Gap calculations are application logic, not stored duplicates unless justified.

## Memories/media

Required:

- Saved trip-location list.
- Option to search/select another place.
- Capture and upload actions.
- Location/date/type metadata.
- Photo/video gallery.
- Processing states.
- Recap action.

## Current-trip dashboard

Required:

- Current date/location context.
- Dominant next action and countdown.
- “Be there by” time.
- Ticket and map access.
- Current lodging and important later transport/event.
- Concise day timeline.
- Alerts/reminders based only on available data.
- Optional weather.

Do not display traffic-aware leave times unless a reliable source provides them. User-set travel buffers must be labeled accordingly.

## Place management

Required fallback chain:

1. Google Places search.
2. Paste/use existing Google Maps URL when supported by current app.
3. Drop a pin/manual coordinates.
4. Custom place name and address.
5. Reuse an existing trip place.
