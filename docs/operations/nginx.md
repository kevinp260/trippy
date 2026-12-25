# Nginx

## Rule

Nginx runs directly on the staging/production host. Application services run in Docker.

## Suggested domain layout

Staging:

```txt
staging.trippy.example.com
api.staging.trippy.example.com
```

Production:

```txt
trippy.example.com
api.trippy.example.com
```

## Reverse proxy model

```txt
Nginx :443
  -> frontend container on the host-bound `FRONTEND_HOST_PORT`
  -> backend container on the host-bound `BACKEND_HOST_PORT`
```

Use different host-bound ports for staging and production if both live on the same server.

Example:

```txt
Staging frontend: 127.0.0.1:3100
Staging backend:  127.0.0.1:8100
Production frontend: 127.0.0.1:3000
Production backend:  127.0.0.1:8000
```

## SSL

Use Certbot or another certificate automation method on the host.

Nginx config files included:

```txt
config/nginx/staging.trippy.conf
config/nginx/prod.trippy.conf
```

## Upload size

Because users upload ticket PDFs/images and private trip media, set:

```nginx
client_max_body_size 100M;
```

Match this with `MAX_MEDIA_UPLOAD_SIZE_MB` in the environment and
`MAX_UPLOAD_MB` in `services/frontend/lib/upload-problem.ts`, which tells people
before they send a file that is too large. Change all three together.

## Media access

Do not serve private media files directly with Nginx in the MVP. Use Django protected download endpoints.

If a later version supports public attachments, split public and private storage clearly.
