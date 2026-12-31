# mega-dl-webui

## Architecture

- **Backend**: Express 5 + WebSocket (ws) on Node.js, ESM throughout
- **Frontend**: Vanilla HTML/CSS/JS ES modules — no framework, no build step, no bundler
- **Container**: Multi-stage Dockerfile — Node 24 on Debian 13 in both stages, with a distroless runtime (no shell)
- **Zero devDependencies**: Test runner is Node.js built-in (`node --test`), formatting/linting via Trunk (not in package.json)

## Critical: Duplicated Constants

`TASK_STATUS` and `WS_MESSAGE` are defined identically in `server/constants.js` and `public/lib/constants.js`. **Both files must be updated together** — there is no shared import or codegen step.

## Data Flow & Key Patterns

- **Task ID = Node ID**: Session-scoped IDs (`s1-0`, `s1-1`, `s2-0`…) serve as both MEGA node identifiers and download task IDs
- **Three module-level Maps** in `server/megaClient.js` (singleton per process): `nodeMap` (id→megajs File), `reverseMap` (File→id), `pathMap` (id→parent path, excludes own name)
- **Batched WS broadcast**: Task updates collect in `broadcastQueue` Map (coalescing rapid updates per task ID), flushed every 50ms
- **Two WS message types**: `STATUS` (full snapshot, replaces client state) vs `TASKS_UPDATE` (incremental delta, per-card DOM patch)
- **`.part` files**: Downloads write to `dest.part` and rename it after the size and enabled integrity checks pass. A short response resumes at the saved offset within `RETRY_COUNT` and stops if a retry makes no progress. A MAC failure waits for a user-initiated retry from byte zero
- **`_sanitizeTask()`**: Strips fields prefixed `_` and `destPath` before client delivery — prevents leaking server filesystem paths
- **Exponential backoff**: Retries use `1000 * 2^tries` — uncapped, default 12 retries (~67 min total window)

## Non-Obvious Behaviors

- **`clearFinished` clears completed, skipped, and cancelled** — failed tasks stay visible for retry
- **Session cleanup**: A skip-only selection retains the share until Clear Finished. Automatic cleanup requires at least one completed transfer and no remaining pending, active, failed, or cancelled tasks
- **Destination checks**: Tasks with the same destination or partial path wait for the active task. Same-size existing files must pass MAC verification before skipping when enabled. A conflict leaves the existing file in place
- **Partial ownership**: A `.part.owner` marker binds a partial to its MEGA source and local file identity. Requeueing the same file after container recreation can resume on the same mount. Missing or mismatched markers leave the files in place and fail the task
- **`VERIFY_DOWNLOADS` env var**: `!== "false"` — any value other than the exact string `"false"` enables verification
- **MAC verification**: Requires a 32-byte MEGA file key. The download worker checks the saved length before verifying the file on disk

## Workflows

- `npm run dev` — Node `--watch` mode for local development
- `npm test` — Node.js built-in test runner (`node --test test/*.test.js`)
- `docker compose -f compose.dev.yaml up -d --build` — local containerized run
- Renovate configuration lives in `.github/renovate.json5`
- Verified shipping dependency merges can propose an automatic patch through the Node release writer. Use a version and changelog PR for other releases. The Mega Publisher App creates the protected version tag after main CI passes.
- Branch ruleset requires `test`, `build`, `analyze` status checks — all changes go through PRs
- `POST /api/demo` — dev-only endpoint to populate fake tasks for screenshots (guarded by `NODE_ENV === "development"`). Demo tasks carry `_demo: true` — `retryTask` silently skips them to avoid hitting missing MEGA nodes

## Compose Files

- `compose.dev.yaml` — local build with `.env` interpolation (PUID, PGID, DOWNLOAD_PATH), sets `NODE_ENV: development` for dev-only endpoints
- `compose.yaml` — end-user reference (pulls from GHCR), `.env` interpolation (PUID, PGID, DOWNLOAD_PATH)

## Testing Conventions

- Use isolated temporary directories for download lifecycle tests and mock MEGA requests
- `node:assert/strict` for assertions, inline fake objects for mocks (no mocking framework)
- `megaClient` tests inject fake megaNodes with mock `.download()` methods
