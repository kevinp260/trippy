# Current-System Inventory Requirements

The existing application is the starting asset. The agent must understand it before proposing replacements.

## Model-level inventory

For each relevant model/table document:

- Purpose and ownership boundary.
- Important fields and constraints.
- Relationships and deletion behavior.
- Current migration state.
- API exposure.
- Frontend usage.
- Permissions.
- Whether it satisfies a V2 requirement.
- Missing data, if any.
- Proposed additive change, if necessary.

Pay particular attention to:

- Trips and destinations.
- Timeline/items/events.
- Start/end and “be there at” times.
- Tickets, files, links, and booking references.
- Location text, Maps URLs, parsed coordinates, and provider IDs.
- Participants and sharing.
- Notes, reminders, costs, and ordering.
- Existing photos/videos and attachments.

## Frontend inventory

Map current routes and components to V2 screens. Classify each as:

- Reuse unchanged.
- Reuse with new styling.
- Refactor into a shared component.
- Replace after parity.
- Retire only after confirmed redundancy.

## API inventory

For every endpoint used by current clients record:

- Method/path.
- Authentication and permissions.
- Request/response schema.
- Pagination/filtering.
- Error behavior.
- Current consumers.
- Compatibility risk.

## Gap analysis principle

A missing V2 display does not automatically mean missing database data. Check whether the data already exists in a different model, attachment, URL, metadata field, or aggregate query before adding schema.
