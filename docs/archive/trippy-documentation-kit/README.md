# Trippy V2 Upgrade Documentation Kit

This kit installs a controlled upgrade plan into an existing Trippy repository. It contains no application code and does not create branches, containers, databases, or migrations during installation.

The installed root `AGENTS.md` becomes the single entry point for Codex or another repository-aware coding agent. The agent is then responsible for inspecting the existing project, selecting non-conflicting names and ports, creating an isolated development environment, preserving the current database, and implementing the redesign incrementally.

## Install

Extract this folder in the **root of the existing repository**—the same directory that contains the current Git metadata and the top-level Compose/configuration files—then run:

```bash
bash trippy-documentation-kit/install.sh
```

The installer:

1. Copies the documentation to `docs/archive/trippy-implementation-archive/`.
2. Preserves an existing root `AGENTS.md` as `docs/archive/trippy-implementation-archive/legacy/AGENTS.before-trippy-merge.md`.
3. Creates a new root `AGENTS.md` that points agents to both the preserved rules and the V2 upgrade documentation.
4. Does not touch application code, Compose files, databases, media, environment files, or Git branches.

After installation, start the agent from the repository root and send:

```text
Read AGENTS.md and begin the Trippy V2 upgrade protocol. Complete Phase 0 only, including repository discovery, isolation planning, and current-system documentation. Do not implement product features yet.
```

## Uninstalling only the documentation

The installer creates `docs/archive/trippy-implementation-archive/INSTALL_MANIFEST.txt`. Use it to identify installed documentation. Restore the preserved legacy `AGENTS.md` manually before removing the upgrade folder.
