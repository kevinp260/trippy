# Resolved Repository Values

The agent must replace placeholders with discovered/selected values and keep this file current.

| Item | Resolved value | Evidence/reason |
|---|---|---|
| Display brand | Trippy | User decision |
| Repository topology | Single Git repository; backend and frontend are directories in one checkout; no submodules/nested repositories | Git discovery and source inventory |
| Stable baseline commit/tag | `main` at `8ad97ac859039cea195481307a92c60cd8dc12f9` | `origin/main` matched at discovery; no tag created because the protocol installation was already uncommitted |
| V2 branch | `trippy-v2` | Dedicated branch created from the recorded baseline |
| Worktree usage/path | No worktree | Protocol files were uncommitted; the preserved runtime already uses a separate `/home/kevin-piranjani/Desktop/tripio` checkout |
| Compose project name | `trippy_v2` | Explicit top-level Compose name isolates generated resources |
| V2 Compose files | `compose.local-isolation.yml` | Standalone non-production isolation file; no existing environment changed |
| Local env files | Ignored `.env.v2.local`; committed `.env.local-isolation.example` | Separate credentials and placeholder-only example |
| Frontend service/port | `frontend`, `127.0.0.1:3200` | 3000/3001/3085 were occupied; container port remains 3000 |
| Backend service/port | `backend`, `127.0.0.1:8200` | 8000/8002/8085 were occupied; container port remains 8000 |
| Database service/name/role/port | `db`; `trippy_v2_dev`; `trippy_v2_dev_user`; `127.0.0.1:55433` | Source DB/role/port are separate; 5432 and 55432 were occupied |
| Redis service/namespace/port | Reserved `redis`; key prefix `trippy_v2`; internal-only, not instantiated | No current Redis use; defer until caching/jobs are implemented |
| Worker/scheduler names | Reserved `media_worker`; scheduler deferred | Do not add idle infrastructure before media processing |
| Object-storage strategy | Current clone uses isolated local media volume; reserve private S3-compatible bucket `trippy-v2-local` and volume `v2_object_storage_data` | No current S3/MinIO; instantiate during approved media phase |
| Legacy/V2 route or flag | Production `/v2/...` routes in the existing Next.js frontend; legacy routes with accepted V2 equivalents redirect into V2; `/v2/globe` redirects to the globe-first dashboard at `/v2` | One upgraded production navigation surface without duplicate product destinations |
| API compatibility strategy | Preserve `/api/v1/`; compatible optional fields/new aggregate endpoints; `/api/v2/` only for material incompatibility | Existing frontend has broad `/api/v1` contracts |
| Structured place ownership | `Place` belongs to the trip owner; `TripPlace` stores trip label/category/order; provider IDs deduplicate per owner | Prevents cross-user provider cache/leakage and keeps collaborator edits within trip permissions |
| Legacy location migration | No automatic backfill; keep text/address/URL/coordinates and use nullable place links | Existing data is ambiguous and must not be guessed |
| Timeline/place workflow | Timeline is primary; pre-saving is optional; confirmed inline locations resolve to owner-scoped places and attach/reuse a trip place in the item workflow; route legs use origin/destination place links; standalone place creation is secondary | Matches the normal user workflow while retaining reusable map/media locations and text-only flexibility |
| Destination promotion | Suggest located endpoint localities and require explicit confirmation before creating `TripDestination` | Avoids treating home airports and layovers as visited destinations |
| Staging hostname/config | `<DEFER_UNTIL_STAGING>` | |
| Production hostname/config | `<DEFER_UNTIL_CUTOVER>` | |
