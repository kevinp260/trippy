# Docker and Environment Requirements

All application services run in containers. Host Nginx remains the only host-level application service for staging/production.

## Environments

- Development: local containers; no Nginx required.
- V2 isolated development: separate Compose project and persistent resources.
- Staging: separate Compose/env/database/media/API credentials and host Nginx config.
- Production: separate Compose/env/database/media/API credentials and host Nginx config.

## Agent responsibilities

After discovery, the agent selects file names and service names consistent with the repository. Do not force examples from these documents.

Each environment should define or document:

- Compose file(s).
- `.env.example` committed without secrets.
- Ignored real environment file.
- Build targets/images.
- Health checks.
- Volumes and networks.
- Database migration execution.
- Static/media handling.
- Worker/scheduler dependencies when introduced.
- Start/stop/log/reset/backup/restore commands.

## Compose guidance

- Prefer Compose project naming over hard-coded global `container_name` values.
- Use health checks rather than sleep-based startup ordering.
- Avoid exposing database/Redis/object storage publicly in staging/production.
- Use internal service DNS names between containers.
- Keep environment-specific overrides small and explicit.
- Ensure the V2 local stack can run without colliding with the preserved current stack.

## Nginx guidance

When staging/production work begins, add host Nginx templates using discovered domains and ports. Include:

- Frontend proxying.
- Backend/API proxying.
- WebSocket support if required.
- Upload-size and timeout rules appropriate for media.
- Security headers.
- TLS assumptions without embedding certificates.
- Separate staging and production files.

Do not create fictional domains; use placeholders until deployment values are known.
