# 02 — Architecture

## Recommended architecture

```txt
Browser / Future Mobile App
          |
          v
Next.js frontend container
          |
          v
Django REST API container
          |
          v
PostgreSQL container
```

Staging/production request flow:

```txt
Internet
  |
  v
Host Nginx
  |------------------------|
  v                        v
Next.js container          Django API container
                            |
                            v
                         PostgreSQL container
```

Development request flow:

```txt
localhost:3000 -> frontend container
localhost:8000 -> backend container
localhost:5432 -> db container, dev only
```

## Backend responsibility

- Authentication.
- Permissions.
- Trip/timeline persistence.
- File upload handling.
- Timeline sorting/gap calculations.
- Share-token permissions.
- API contracts for web and future mobile.

## Frontend responsibility

- Route-based UI.
- Forms and validation UX.
- Timeline rendering.
- Quick actions.
- Responsive layout.
- SEO for public pages/shared pages where relevant.

## Database

Use PostgreSQL in every environment. Avoid SQLite even in development, because file upload metadata, timezone behavior, JSON fields, indexes, and production parity matter.

## File storage

Local mode (the default):

- Store media files in a Docker named volume mounted into the backend container.
- Serve media through backend authenticated endpoints, not public static paths, for private ticket documents.

S3 mode:

- Set `USE_S3_STORAGE=true` and configure the bucket variables documented in
  `docs/10-security-and-storage.md`.
- Keep the bucket private. The existing authenticated backend endpoints enforce
  trip permissions and stream the selected object to the client.
- Keep static files on the existing local static volume.

## Auth recommendation

For web + future mobile, keep Django REST Framework + JWT authentication at the API layer.

Practical recommendation:

- Use JWT access + refresh tokens in Django for the core API.
- For the web app, store those tokens in secure HttpOnly cookies managed by Next.js route handlers.
- Route browser requests through same-origin Next.js auth/API proxy endpoints so frontend JavaScript never reads the tokens directly.
- Keep direct bearer-token usage available for future mobile clients.

## API versioning

All API routes should live under:

```txt
/api/v1/
```

This keeps future mobile compatibility cleaner.
