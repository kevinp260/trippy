# 10 — Security and Storage

## Data sensitivity

Trip data can contain sensitive personal information:

- Travel dates.
- Location history.
- Ticket files.
- Booking references.
- Hotel details.
- Personal notes.

Treat all trip data as private by default.

## Security requirements

- Authentication required for private trips.
- Email verification is required before an account can use the API, enforced on
  login and by the default permission class. Google accounts arrive verified.
- Password reset uses allauth's single-use, time-limited key and answers
  identically whether or not the address has an account.
- Changing or resetting a password revokes every refresh token the account holds.
- The endpoints that send mail on unauthenticated input are rate limited per IP
  (`THROTTLE_PASSWORD_RESET`, `THROTTLE_RESEND_VERIFICATION`,
  `THROTTLE_SOCIAL_LOGIN`).
- Object-level permissions for every trip, item, file, and link.
- Protected downloads for attachments.
- Share tokens must be random, high entropy, and stored hashed.
- Upload size and file type limits.
- No executable uploads.
- CORS restricted by environment.
- Secure production cookies/settings.
- HTTPS-only in staging/prod.

## Recommended Django security settings

Production:

```txt
DEBUG=False
SECURE_SSL_REDIRECT=True
SESSION_COOKIE_SECURE=True
CSRF_COOKIE_SECURE=True
SECURE_HSTS_SECONDS=31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS=True
SECURE_HSTS_PRELOAD=True
ALLOWED_HOSTS configured from env
CORS_ALLOWED_ORIGINS configured from env
```

## Local file storage

Local storage is the default (`USE_S3_STORAGE=false`) and uses the private media
volume mounted at:

```txt
backend_media:/app/media
```

Files are accessed through:

```txt
GET /api/v1/attachments/{attachment_id}/download/
```

The view checks permissions and returns the file.

## S3-compatible object storage

Set `USE_S3_STORAGE=true` to use a private Amazon S3 or S3-compatible bucket for
new and existing Django file fields. Configure:

```txt
AWS_STORAGE_BUCKET_NAME       required
AWS_LOCATION                  optional relative object-key prefix, e.g. media
AWS_S3_REGION_NAME            optional for compatible providers; set for AWS
AWS_S3_ENDPOINT_URL           optional custom endpoint including the scheme
AWS_S3_ADDRESSING_STYLE       optional: path or virtual
AWS_ACCESS_KEY_ID             optional when the boto credential chain is available
AWS_SECRET_ACCESS_KEY         required with AWS_ACCESS_KEY_ID
AWS_SESSION_TOKEN             optional temporary-credential token
```

The backend uses Signature V4, does not overwrite matching object names, and
keeps generated object URLs signed. The application does not return those URLs
to clients: existing authenticated API endpoints perform the permission check
and stream the private object. Do not grant public bucket or object access.

The browser pre-resizes trip media photos using
`NEXT_PUBLIC_MEDIA_PREPROCESS_MAX_DIMENSION` (default `2560`) and a high-quality
WebP pass controlled by `NEXT_PUBLIC_MEDIA_PREPROCESS_QUALITY` (default `92`).
Unsupported browsers fall back to the original upload.

The backend stores validated photos privately as pending, then the Docker
`media_worker` corrects EXIF orientation, downsizes images whose longest edge
exceeds `MEDIA_IMAGE_MAX_DIMENSION` (default `2560`), and encodes them as WebP at
`MEDIA_IMAGE_WEBP_QUALITY` (default `85`). `MEDIA_IMAGE_WEBP_METHOD` defaults to
`4`, avoiding the previous maximum-effort encoder delay. Queue polling, stale
job recovery, and retries are configured through
`MEDIA_PROCESSING_POLL_SECONDS`, `MEDIA_PROCESSING_STALE_SECONDS`, and
`MEDIA_PROCESSING_MAX_ATTEMPTS`. Video and document uploads are not transcoded.

Pending or failed media cannot be downloaded. Successful processing removes the
temporary upload; permanent failures also remove it so uncompressed files do not
accumulate. The media database row remains visible with a safe error message so
the user can delete it or upload the image again.

With `AWS_STORAGE_BUCKET_NAME=your-trippy-bucket` and `AWS_LOCATION=media`, an
object whose Django file name is `trips/{trip_id}/media/{media_id}.webp` is stored
at `s3://your-trippy-bucket/media/trips/{trip_id}/media/{media_id}.webp`. Do not
include the prefix in the bucket name or add leading/trailing slashes to
`AWS_LOCATION`. Leave `AWS_LOCATION` empty to store objects at the bucket root.

Grant the backend identity only the bucket/object operations it needs to read,
create, inspect, and delete Trippy media. Prefer workload/IAM roles over static
keys where the deployment platform supports them. Keep static credentials only
in the ignored environment file or deployment secret store.

### Existing media cutover

Enabling S3 does not copy files automatically. Existing database rows already
contain relative object names such as `trips/{trip_id}/...`, so those exact keys
must exist in the bucket before the flag is enabled:

1. Back up the database and the environment's backend media volume.
2. Copy the contents of `/app/media/` into the configured `AWS_LOCATION` prefix
   (or the bucket root when it is empty), preserving every relative file name.
3. Verify the copied object count and checksums with provider tooling.
4. Enable `USE_S3_STORAGE=true`, restart the backend, and test representative
   attachment and media downloads through the authenticated API.
5. If verification fails, set the flag back to `false` and restart. Keep the
   local backup until the S3 cutover and backup policy have been validated.

Virus scanning and expiration policies for temporary exports remain future
hardening work.

## Future account-tier storage quotas

Before account tiers permit unrestricted uploads, add quota enforcement around
all user-owned stored objects:

- Define a byte allowance per account tier and expose current usage plus the
  allowance through an authenticated account endpoint.
- Charge optimized media by its stored `size_bytes`; include trip covers and
  timeline attachments in the same owner-level total.
- Reserve bytes atomically before saving an object so concurrent uploads cannot
  exceed the allowance, then reconcile the reservation with the final stored
  size or release it after a failed upload.
- Release usage when an object is deleted and provide an administrative
  reconciliation command that recalculates usage from persisted files.
- Reject over-quota uploads before sending data to S3 where possible, with a
  stable API error code the frontend can use to show upgrade or cleanup actions.

## Database backups

Production should have:

- Automated PostgreSQL backups.
- Backup retention policy.
- Restore test process.
- Media backup strategy.

This can be added after MVP but must be planned before real users.
