# Isolation and Data Preservation

A Git branch protects code history but does not isolate databases, media, Redis, environment variables, or running containers. V2 must use independent persistent resources.

## Required isolation layers

1. Dedicated Git branch; worktree preferred when practical.
2. Separate Docker Compose project/environment.
3. Separate database and persistent volume.
4. Separate Redis namespace/instance or volume.
5. Separate S3 bucket/prefix or local object-storage volume.
6. Separate local ports and optional local hostnames.
7. Separate staging environment before production rollout.

## Agent procedure

1. Record the stable baseline commit/tag.
2. Inspect uncommitted work and preserve it.
3. Select a branch/worktree strategy based on repository topology.
4. Inventory occupied ports and current Compose projects.
5. Create V2-specific non-production environment scaffolding using current conventions.
6. Generate ignored local secrets and committed `.env.example` placeholders.
7. Create a verified backup of the source development database.
8. Restore into an isolated V2 database.
9. Sanitize personal data when the source is production-derived.
10. Copy or isolate media only as necessary; never expose private production files casually.
11. Run the current environment and V2 environment independently.
12. Document start, stop, reset, backup, and restore commands.

## Worktree guidance

Use a worktree when it improves side-by-side operation and the tools can operate reliably outside the original checkout. A worktree is not mandatory if a dedicated branch plus fully isolated containers is safer in the agent environment.

## Database clone rules

- Prefer native database dump/restore tools.
- Store dumps outside the repository.
- Verify restore success with table counts, migration state, and a basic application smoke test.
- Do not overwrite the source database.
- Document how the V2 database can be reset from the preserved dump.

## Completion evidence

- Current application still starts against its original development data.
- V2 starts under a different Compose project and database.
- Container, network, and volume names do not collide.
- No real secret is committed.
- The backup and restore procedure has been tested.
