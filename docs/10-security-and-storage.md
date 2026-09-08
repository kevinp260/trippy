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
`config/backup/pg-backup.sh` from its own small image (`config/backup/`, which
is `postgres:17-alpine` plus `aws-cli`). Every 24 hours it dumps the database to
a local volume, copies it to object storage, and prunes **both** copies at **14
days**.

Fourteen days is stated publicly in Privacy Policy section 12, so the number in
the script and the number in the document move together. `AGENTS.md` has the
rule.

Four things about the script are deliberate:

- `pg_dump` compresses the file itself instead of being piped into `gzip`.
  Through a pipe the shell reports `gzip`'s exit status, not `pg_dump`'s, so a
  database that refused the connection still looked like a success and left a
  twenty-byte file that promoted straight to a backup.
- The file is then read back and checked for a dump header before being named as
  a backup. `pg_dump` can exit 0 having written a truncated file if the
  connection drops late, and a compressed empty file is a perfectly valid gzip.
- Age comes from the timestamp in the filename, not from S3's `LastModified`,
  which a re-upload would refresh and quietly extend the retention period.
  Objects under the prefix that this script did not write are left alone.
- Pruning is by age and runs even when the dump failed. Keeping the last backup
  alive until a new one succeeds would hold personal data past the period the
  policy promises, and a retention promise that bends whenever something breaks
  is not a promise. The cost is that dumps failing for fourteen days leaves
  nothing to restore from — which is why failures are logged at `ERROR` and why
  the restore test below matters.

### Where they go

`BACKUP_S3_BUCKET` if set, otherwise `AWS_STORAGE_BUCKET_NAME` — the media
bucket — under the `backups/` prefix. With no bucket configured the service
still runs and keeps local dumps only, which is what staging does until it has a
bucket of its own.

Sharing the media bucket was chosen deliberately. It buys off-host durability
for one configuration change, and it costs blast radius: the backend already
holds credentials for that bucket, and a dump holds every account's data. Two
settings keep the two apart, and **both need checking on the server**:

- **`AWS_LOCATION` must be set** (the template uses `media`). It is optional in
  `config/storage.py`, and left empty the application's storage covers the whole
  bucket — including `backups/`.
- **`BACKUP_AWS_ACCESS_KEY_ID` / `BACKUP_AWS_SECRET_ACCESS_KEY` should be their
  own key**, ideally write-only and scoped to `backups/`. Left empty the job
  reuses the media credentials, which works but means one leaked key exposes
  both. The application never needs to read a backup, so the stronger fence is
  an explicit deny on the application's own identity:

```json
{
  "Effect": "Deny",
  "Action": "s3:*",
  "Resource": "arn:aws:s3:::<bucket>/backups/*"
}
```

Set an S3 lifecycle rule expiring `backups/` at 14 days as well. The script
prunes, but a rule on the bucket keeps the promise even if the service is not
running.

`BACKUP_S3_SSE` defaults to `AES256`. Real S3 supports that natively; some
S3-compatible providers want KMS configured first and will reject the upload
with `NotImplemented`. The job logs the failure and keeps the local copy rather
than retrying without encryption — if your provider refuses it, turn on
bucket-default encryption and set `BACKUP_S3_SSE=` empty.

**There is no alerting on any of this.** Nothing tells you that dumps have
stopped. Until there is, check the service periodically:

```sh
docker compose -f compose.prod.yml logs --tail 20 db_backup
```

### Restore test

Verified against the dev database on 8 September 2026, both from the local
volume and by downloading the uploaded object back out of a bucket: each
restored into an empty PostgreSQL 17 with no errors, giving 41 tables and
matching row counts. Repeat it against a real backup before relying on it, and
after any PostgreSQL major-version change:

```sh
docker run -d --name restore_check -e POSTGRES_PASSWORD=x -e POSTGRES_DB=check \
  -v trippy_prod_db_backups:/backups postgres:17-alpine
docker exec restore_check sh -c \
  'gunzip -c /backups/trippy-<stamp>.sql.gz | psql -U postgres -d check'
docker exec restore_check psql -U postgres -d check -c 'select count(*) from trips_trip'
docker rm -f restore_check
```

Test the stored copy too, not only the local one — that is the copy that matters
when the host is gone. `aws s3 cp s3://<bucket>/backups/<name> .` and restore
that file the same way.

### Not covered

- **Media.** Photos, videos and attachments are not backed up by this job. With
  `USE_S3_STORAGE` on they live in the bucket, so they survive losing the host.
  What is and is not worth protecting them from is a decision, recorded below.
- **Alerting.** Nothing tells you dumps or uploads have stopped.

## Media durability, and what it is for

The operator's position, and the one this repository is built around: **media a
user deleted is not ours to keep.** Losing it is the point. What we take
responsibility for is media lost for reasons the user had no part in — a leaked
key, a mass delete nobody asked for, a failure at the provider.

That rules out the obvious answer. Plain bucket versioning retains every deleted
object indefinitely, which means the tickets, passport copies and photos people
asked us to remove would sit in the bucket instead. It would also make two
sentences of the Privacy Policy untrue: section 12 keeps photos and videos "until
deleted from the trip or the account", and section 10.4 says account deletion
includes the files in object storage. Retained versions are retained personal
data, whatever the console calls them.

The two risks split cleanly, and only one of them has an answer inside the
bucket:

| | |
|---|---|
| A user deletes their own media | Nothing to do. It should go, and it does. |
| A leaked key wipes or encrypts the bucket | Versioning **with a noncurrent-version expiration**, so there is a window to recover and then the bytes really go. |
| The provider loses or corrupts the bucket | Only a copy somewhere else helps. Versions live in the same bucket, in the same region, under the same account. |

This is now configured. `config/s3/` holds the bucket settings — versioning on,
with a noncurrent expiration of **14 days** on the `media/` prefix, the same
window the backups use. Long enough to notice a compromise, short enough that a
user's deletion still completes inside a period the policy describes. Apply it
with `./config/s3/apply.sh <bucket>`, using an administrative key rather than the
application's; it is idempotent and reads the result back.

Two things follow from it:

- `storage.delete()` writes a delete marker rather than removing the object. The
  sweeper in `apps/accounts/storage_cleanup.py` still reports success and needs
  no change, but the bytes go when the expiration fires.
- Privacy Policy section 12 says so, in the "Deleted files" line, and 10.4 points
  at it. Change the window and both change with it.

The backup job is already safe either way: it deletes its own objects by version
id, so a versioned bucket cannot leave a dump sitting behind a delete marker
past its fourteen days. Verified against a versioned bucket, not assumed.

Protection against the provider itself is still open. It needs a second bucket
in another region, or another provider, and replication that does **not** copy
delete markers — otherwise the copy either loses deletions or keeps them
forever, and both are wrong here. That is a cost decision as much as a technical
one, so it is deliberately not built.

## Log retention

Container logs go to Docker's `json-file` driver; nginx writes to
`/var/log/nginx/trippy/`. Both are kept **30 days**, which is what Privacy
Policy section 12 states.

Age is enforced by logrotate, using the files in `config/logrotate/`. Without
this nothing enforces the period and the policy's 30 days is not true, because
Docker keeps container logs forever by default.

```sh
# nginx needs the directory before it starts, or it will not come up.
sudo mkdir -p /var/log/nginx/trippy && sudo chown www-data:adm /var/log/nginx/trippy

sudo cp config/logrotate/trippy-docker /etc/logrotate.d/trippy-docker
sudo cp config/logrotate/trippy-nginx  /etc/logrotate.d/trippy-nginx
sudo nginx -t && sudo systemctl reload nginx
sudo logrotate --debug /etc/logrotate.conf | grep -A1 'rotating pattern'
```

**Leave `/etc/logrotate.d/nginx` alone.** Trippy's vhosts write to their own
directory (the `access_log` and `error_log` lines in `config/nginx/`), so this
config does not overlap the distribution's `/var/log/nginx/*.log` and the two
coexist. That is the point of the separate directory: on a server hosting more
than Trippy, one glob over the shared path would collide — logrotate reports
`duplicate log entry` and skips the file, so Trippy's logs would never rotate —
and deleting the distribution's config to make room would impose our 30 days on
every other site the server answers for.

The Docker file is different: Docker stores every container's log under the same
path with no name to filter on, so it governs the whole host. Where that host
runs other containers, this bounds their logs too.

That was put to the operator in September 2026 and accepted — the production
host runs other applications, and 30 days applies to all of them. The
alternative was Docker's default of keeping them forever. If some future service
on that host needs longer history, it needs its own logging arrangement rather
than a change here, because this file is what makes the Privacy Policy's 30 days
true for Trippy.

The `logging:` blocks in the compose files are a separate thing: a 20 MB cap per
container so a runaway loop cannot fill the host between nightly rotations. They
bound size, not age.
