# 0008 — Media is private and belongs to the trip

- **Status:** Accepted
- **Date:** 2026-07-16

## Context

Memories needs real photo and video storage for private trips. The original
storage plan (a local volume first, S3-compatible storage later) had not
settled how files would be processed.

## Decision

- `MediaAsset` belongs to a trip and can be tagged with one of its places. Its
  files are never served from a public path. Downloads go through
  authenticated endpoints that check trip access, and responses carry
  cache-control headers.
- Storage is the local media volume by default. A private S3-compatible bucket
  is used when `USE_S3_STORAGE=true`.
- Photos are queued and processed by `media_worker`: orientation, resize, WebP.
  The queue lives in PostgreSQL, so no Redis is needed. (Added after the first
  version, which processed synchronously.)
- `uploaded_by` records who added a media item (added 2026-09-08). Uploader
  attribution is never guessed for older rows.
- Storage is limited per trip and per account by `settings.STORAGE_PLANS`.

## Alternatives

From the old log:
- Add MinIO and a worker straight away.
- Reuse the timeline attachment model for media.

## Consequences

Uploads pass through Django. On a shared trip, media stays with the trip when
its uploader leaves (see 0011). Retention of deleted media is covered by 0013.
