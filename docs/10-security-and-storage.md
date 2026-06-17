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

## File storage MVP

Use private local media volume:

```txt
backend_media:/app/media
```

Files are accessed through:

```txt
GET /api/v1/attachments/{attachment_id}/download/
```

The view checks permissions and returns the file.

## Future object storage

Later support:

- S3-compatible storage.
- Presigned URLs.
- Virus scanning if the app grows.
- File expiration policies for temporary exports.

## Database backups

Production should have:

- Automated PostgreSQL backups.
- Backup retention policy.
- Restore test process.
- Media backup strategy.

This can be added after MVP but must be planned before real users.
