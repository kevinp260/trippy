from __future__ import annotations

import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path


def main() -> int:
    kit_dir = Path(__file__).resolve().parent
    repo_root = Path(sys.argv[1] if len(sys.argv) > 1 else Path.cwd()).resolve()
    package_docs = kit_dir / "package" / "docs"
    destination = repo_root / "docs" / "trippy-implementation-archive"
    root_agents = repo_root / "AGENTS.md"
    legacy_dir = destination / "legacy"

    if not package_docs.exists():
        raise SystemExit(f"Package documentation not found: {package_docs}")

    destination.mkdir(parents=True, exist_ok=True)
    legacy_dir.mkdir(parents=True, exist_ok=True)

    preserved_legacy = False
    if root_agents.exists():
        existing_text = root_agents.read_text(encoding="utf-8", errors="replace")
        is_our_pointer = "TRIPPY_V2_UPGRADE_ROOT_POINTER" in existing_text
        if not is_our_pointer:
            legacy_path = legacy_dir / "AGENTS.before-trippy-merge.md"
            legacy_path.write_text(existing_text, encoding="utf-8")
            preserved_legacy = True

    mutable_paths = {
        Path("decisions/RESOLVED_VALUES.md"),
        Path("decisions/DECISION_LOG.md"),
        Path("status/IMPLEMENTATION_STATUS.md"),
    }
    for source in package_docs.rglob("*"):
        if not source.is_file():
            continue
        relative = source.relative_to(package_docs)
        target = destination / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        if relative in mutable_paths and target.exists():
            continue
        shutil.copy2(source, target)

    pointer = """# AGENTS.md\n\n<!-- TRIPPY_V2_UPGRADE_ROOT_POINTER -->\n\nThis repository is undergoing the controlled **Trippy V2** upgrade. This file is the mandatory entry point for every AI coding agent.\n\n## Required reading order\n\n1. If it exists, read `docs/archive/trippy-implementation-archive/legacy/AGENTS.before-trippy-merge.md` first. Those are the pre-existing repository rules and remain binding unless they directly conflict with an explicit V2 safety rule.\n2. Read `docs/archive/trippy-implementation-archive/agent/00_START_HERE.md`.\n3. Follow its ordered document index. Do not skip the discovery and isolation gates.\n\n## Immediate instruction\n\nBegin with Phase 0 only: inspect the repository, resolve local placeholders from existing project data, record decisions, establish a safe isolation plan, and document the current system. Do not implement product features, database migrations, or UI replacement until the Phase 0 completion gate is satisfied.\n"""
    root_agents.write_text(pointer, encoding="utf-8")

    manifest = destination / "INSTALL_MANIFEST.txt"
    manifest.write_text(
        "Installed: " + datetime.now(timezone.utc).isoformat() + "\n"
        + f"Repository root: {repo_root}\n"
        + f"Legacy AGENTS preserved: {preserved_legacy}\n"
        + "Root entry point: AGENTS.md\n"
        + "Documentation root: docs/archive/trippy-implementation-archive/\n",
        encoding="utf-8",
    )

    print(f"Installed Trippy V2 documentation into: {destination}")
    print(f"Created root agent entry point: {root_agents}")
    if preserved_legacy:
        print("Preserved the previous AGENTS.md under the upgrade documentation legacy folder.")
    print("No application code, Git branches, containers, databases, or environment files were changed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
