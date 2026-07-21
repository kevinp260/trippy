# Media, Location Assignment, and Trip Recap

## Goals

- Capture a photo directly when browser/device support allows.
- Upload photos and videos.
- Assign media to an existing trip location or add/select another place.
- Store originals and derivatives in S3-compatible storage.
- Present location-filtered galleries.
- Generate an optional recap without blocking web requests.

## Storage pattern

Prefer direct-to-object-storage uploads through signed URLs:

1. Client requests upload authorization.
2. Backend validates user, trip, file metadata, limits, and destination key.
3. Client uploads directly to object storage.
4. Client/backend finalizes the media record.
5. Worker creates thumbnails/transcodes when required.

## Data to evaluate against existing models

- Media owner and trip.
- Location assignment.
- Original object key.
- Preview/thumbnail object keys.
- MIME type, size, dimensions, duration.
- Capture/upload timestamp.
- Optional EXIF coordinates and user confirmation.
- Processing state and error.
- Visibility/share status.

## Security

- Private bucket by default.
- Signed, short-lived access URLs.
- Validate MIME and actual file signatures.
- Enforce file and trip quotas.
- Strip or handle sensitive metadata deliberately.
- Prevent cross-user object-key access.
- Clean failed/incomplete uploads and orphaned objects.

## Recap

Implement recap generation later as an asynchronous job using a containerized media tool such as FFmpeg. Start with deterministic, simple templates before AI-generated editing. Preserve source media and store generated recap as a separate asset.
