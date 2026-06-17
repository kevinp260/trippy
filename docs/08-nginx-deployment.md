# 08 — Nginx Deployment

## Rule

Nginx runs directly on the staging/production host. Application services run in Docker.

## Suggested domain layout

Staging:

```txt
staging.tripline.example.com
api.staging.tripline.example.com
```

Production:

```txt
tripline.example.com
api.tripline.example.com
```

## Reverse proxy model

```txt
Nginx :443
  -> frontend container on localhost:3001 or 127.0.0.1:3000
  -> backend container on localhost:8001 or 127.0.0.1:8000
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
config/nginx/staging.tripline.conf
config/nginx/prod.tripline.conf
```

## Upload size

Because users upload ticket PDFs/images, set:

```nginx
client_max_body_size 20M;
```

Match this with Django upload limits.

## Media access

Do not serve private media files directly with Nginx in the MVP. Use Django protected download endpoints.

If a later version supports public attachments, split public and private storage clearly.
