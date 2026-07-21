# Database Evolution Rules

## General strategy

Evolve the existing schema additively. Do not rebuild the database around the mockups.

## Likely concepts to evaluate—not automatically create

- Structured place/provider reference.
- Trip-to-place association and sequence.
- General destination coordinates for globe markers.
- Media asset and location assignment.
- Upload state and object-storage metadata.
- User-selected travel buffer/reminder settings.
- Dashboard aggregation fields only when they cannot be derived.

The agent must map each concept to existing models first.

## Place data separation

Separate user-owned data from provider-derived data where the existing schema allows:

- User-owned: aliases, notes, labels, trip association, selected category, manual coordinates, custom place status.
- Provider-derived: provider name, provider place ID, formatted address, provider coordinates, types, refresh timestamp.

Do not create a global permanent cache of Google Places content. Store provider identifiers and retain only data allowed by the applicable service terms. The implementation must make refreshability explicit.

## Coordinates

Plain latitude/longitude fields are sufficient for markers and map centering. Add PostGIS only if the project needs spatial indexing, radius queries, route geometry, geofencing, or similar server-side spatial operations and the tradeoff is documented.

## Migration delivery

For each schema change provide:

- Reason and mapped requirement.
- Backward compatibility analysis.
- Data migration plan if needed.
- Migration test against cloned data.
- Rollback or remediation procedure.
- API and frontend rollout order.
