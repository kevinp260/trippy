# Autonomous Decisions and Placeholders

The documentation deliberately avoids hard-coding repository-specific values. Resolve them from the existing project instead of asking the user to create files manually.

## Values to discover and choose

Record all chosen values in `decisions/RESOLVED_VALUES.md`:

- Baseline branch/tag or commit.
- V2 branch name.
- Whether a worktree is used and its path.
- Compose project name.
- V2 Compose file/override names.
- Local environment file names.
- Backend, frontend, database, Redis, worker, and object-storage service names.
- Non-conflicting host ports.
- Database name and role for V2.
- Volume/network names or Compose-generated strategy.
- S3 bucket/prefix or MinIO volume names.
- API versioning or feature-flag strategy.
- Legacy/V2 route strategy.
- Staging hostnames and Nginx file names when staging work begins.

## Selection rules

- Prefer the project’s current naming conventions.
- Avoid unnecessary renames.
- Use names clearly isolated from the preserved environment.
- Detect occupied ports; do not assume examples from documentation.
- Use Compose project isolation rather than globally fixed container names where possible.
- Keep real secrets in ignored local environment files.
- Create and maintain `.env.example` files with placeholders only.

## When to proceed without asking

Proceed autonomously when the choice is local, reversible, and inferable from the repository—for example selecting an unused port or naming a local Compose project.

Ask for user input only when a decision materially affects product behavior, incurs external cost, requires unavailable credentials, risks irreversible data changes, or has multiple incompatible business outcomes.

## Decision quality

For each significant choice record:

- Context.
- Options considered.
- Chosen option.
- Reason.
- Consequences.
- Reversal plan.
