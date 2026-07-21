# Component Catalog

Build shared primitives before page-specific composition.

## Shell

- `AppShell`
- `Sidebar`
- `MobileNavigation`
- `TopNavigation`
- `PageHeader`
- `ContentSection`

## Controls

- Primary/secondary/tertiary/icon buttons.
- Search input and autocomplete.
- Select, date/time inputs, file input.
- Tabs only where content modes are genuinely related.
- Menu, tooltip, dialog, toast.

## Travel components

- `TripCard`
- `DestinationChip`
- `Timeline`
- `TimelineItem`
- `TimelineGap`
- `NextActionCard`
- `TicketAction`
- `PlaceCard`
- `PlaceAutocomplete`
- `TripPlaceMarker`
- `TripArc`
- `MapContainer`
- `GlobeContainer`
- `WeatherSummary`
- `AlertCard`
- `TravelBufferControl`

## Media

- `MediaUploadPanel`
- `CaptureAction`
- `MediaCard`
- `LocationPicker`
- `ProcessingStatus`
- `RecapCard`

## System states

- Loading skeletons.
- Empty state.
- Error state.
- Permission denied.
- Offline/map unavailable.
- WebGL unsupported.
- Provider quota/error fallback.

## Rules

- Components consume tokens, not raw values.
- Pages compose components rather than duplicating styling.
- Every interactive component supports keyboard use and visible focus.
- Map overlays use a shared overlay surface style.
- Status chips are semantic, not decorative.
- Component APIs should remain domain-oriented and avoid provider-specific leakage where possible.
