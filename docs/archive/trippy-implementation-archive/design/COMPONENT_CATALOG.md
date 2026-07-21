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
- `TravelIcon` (semantic item type: flight, rail, bus, stay, event, activity, food, transfer, reminder, custom)
- `PlaceIcon` (semantic place category: city, airport, station, hotel, venue, restaurant, activity, other)
- `MetricCard`
- `NextActionCard`
- `TicketAction`
- `PlaceCard`
- `PlaceAutocomplete`
- `TripPlaceMarker`
- `TripArc`
- `MapContainer`
- `GlobeContainer`
- `GlobeControlCluster` (spin, tilt, reset, and bounded zoom)
- `WeatherSummary`
- `AlertCard`
- `TravelBufferControl`

## Detail records

- `DetailSection`
- `EditorWorkspace`
- `EditorContextRail`
- `FactGrid`
- `Fact`
- `ResourceList`
- `ResourceRow`
- `ChecklistRow`
- `InlineEmpty`

Use these for booking references, provider/payment facts, links, attachments, checklists, route legs, and record metadata. A timeline item detail page should be read-first with an explicit edit command; do not make a dense form the only way to inspect stored data.

Trip and timeline edit routes compose their validated domain forms inside `DetailSection` and pair them with an `EditorContextRail`. Embedded forms must inherit the V2 field, spacing, action, and section treatments instead of introducing a second legacy card shell. Repeated route legs may remain individually framed because they are reorderable records; the page and form containers themselves are not nested cards.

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
- Create and edit routes use the same section and resource primitives as their read views.
- Every interactive component supports keyboard use and visible focus.
- Map overlays use a shared overlay surface style.
- Dashboard map overlays consume the shared glass tokens; do not assign independent opacity or blur values per card.
- Status chips are semantic, not decorative.
- Travel and place icons use the shared category presentation map. Do not choose page-local icon colours.
- Display headings use the V2 travel editorial face; compact controls, metadata, and body copy use the interface face.
- Component APIs should remain domain-oriented and avoid provider-specific leakage where possible.
