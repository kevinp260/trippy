# 13 — Codex Start Prompts

## Prompt 1 — Bootstrap repo

```txt
Read AGENTS.md and all docs in docs/. Start with Phase 1 only. Create a Django backend, Next.js frontend, and Docker Compose development setup with PostgreSQL. Do not implement product features yet beyond health endpoints. Keep the repository clean and document run commands.
```

## Prompt 2 — Backend MVP

```txt
Continue from the existing repository. Implement the backend MVP: trips, timeline items, attachments, links, checklist items, permissions, serializers, viewsets, and timeline sorting/gap calculations. Add tests. Keep API under /api/v1/. Do not build frontend screens yet except updating API types/docs if needed.
```

## Prompt 3 — Frontend MVP

```txt
Continue from the existing repository. Implement the Next.js frontend MVP using the existing API. Build login/register, trip list, trip detail timeline, add/edit timeline item, attachment/link UI, and gap display. Follow docs/09-ui-brandbook.md closely. Keep UI simple and responsive.
```

## Prompt 4 — Deployment

```txt
Continue from the existing repository. Prepare staging and production Docker Compose workflows and Nginx configuration based on the config templates. Do not introduce host-level services except Nginx. Add deployment documentation and verify environment variable naming is consistent.
```

## Prompt 5 — Polish

```txt
Continue from the existing repository. Add share links, print itinerary, calendar export, missing-info warnings, and Today mode. Keep the product lightweight. Add tests and update documentation.
```
