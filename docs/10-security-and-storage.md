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

The `db_backup` service in `compose.staging.yml` and `compose.prod.yml` runs
`config/backup/pg-backup.sh`: a `pg_dump` every 24 hours into its own volume,
and a prune of anything older than **14 days**.

Fourteen days is stated publicly in Privacy Policy section 12, so the number in
the script and the number in the document move together. `AGENTS.md` has the
rule.

Two things about the script are deliberate:

- A dump is written under `.partial` and moved into place only on success, so a
  dump killed halfway through never leaves a file that looks restorable.
- Pruning is by age and runs even when the dump failed. Keeping the last backup
  alive until a new one succeeds would hold personal data past the period the
  policy promises, and a retention promise that bends whenever something breaks
  is not a promise. The cost is that dumps failing for fourteen days leaves
  nothing to restore from — which is why failures are logged at `ERROR` and why
  the restore test below matters.

**There is no alerting on any of this.** Nothing tells you that dumps have
stopped. Until there is, check the service periodically:

```sh
docker compose -f compose.prod.yml logs --tail 20 db_backup
```

### Restore test

Verified against the dev database on 8 September 2026: a dump restored into an
empty PostgreSQL 17 with no errors, giving 41 tables and matching row counts.
Repeat it against a real backup before relying on it, and after any PostgreSQL
major-version change:

```sh
docker run -d --name restore_check -e POSTGRES_PASSWORD=x -e POSTGRES_DB=check \
  -v trippy_prod_db_backups:/backups postgres:17-alpine
docker exec restore_check sh -c \
  'gunzip -c /backups/trippy-<stamp>.sql.gz | psql -U postgres -d check'
docker exec restore_check psql -U postgres -d check -c 'select count(*) from trips_trip'
docker rm -f restore_check
```

### Not covered

- **Media.** Photos, videos and attachments live in the backend media volume and
  are not backed up. The database would restore with rows pointing at files that
  are gone. S3 storage with versioning is the intended answer; until then, media
  is the gap.
- **Off-host copies.** Backups sit on the same host as the database, so they
  survive a bad migration or an accidental delete but not the loss of the host.

## Log retention

Container logs go to Docker's `json-file` driver; host nginx writes to
`/var/log/nginx/`. Both are kept **30 days**, which is what Privacy Policy
section 12 states.

Age is enforced by logrotate, using the files in `config/logrotate/`. Install
them on the host:

```sh
sudo cp config/logrotate/trippy-docker /etc/logrotate.d/trippy-docker
sudo cp config/logrotate/trippy-nginx  /etc/logrotate.d/trippy-nginx
sudo rm /etc/logrotate.d/nginx          # or two globs collide; see the file
sudo logrotate --debug /etc/logrotate.conf
```

Without that step nothing enforces the period and the policy's 30 days is not
true, because Docker's default keeps container logs forever.

The `logging:` blocks in the compose files are a separate thing: a 20 MB cap per
container so a runaway loop cannot fill the host between nightly rotations. They
bound size, not age.
