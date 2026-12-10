# CONFIGVAULT

Local-first configuration management and comparison for backend services. This repository contains the **initial runnable milestone**: a Fastify API, a React/Vite dashboard, JSONL persistence and a focused test suite.

The long-term vision (source-code dependency discovery, dependency graphs, impact analysis, rollback) is **not implemented yet**. See [Current limitations](#current-limitations).

## Requirements

- Node.js 22+
- npm 10+
- No Python, Docker, GPU, accounts or external services. Everything runs locally and offline.

## Install

```bash
npm install
```

Workspaces are installed from the repository root. There is a single lockfile.

## Run

### Development (recommended)

```bash
npm run dev
```

Starts both processes:

| Service | URL |
| --- | --- |
| Dashboard (Vite) | http://127.0.0.1:5173 |
| API (Fastify + tsx watch) | http://127.0.0.1:3000/health |

The Vite dev server proxies `/api` and `/health` to the API, so the browser talks only to the frontend origin.

### Built / single-process mode

```bash
npm run build
npm start
```

The built frontend is served by the API at http://127.0.0.1:3000 and all API endpoints remain available.

### Other scripts

| Script | Purpose |
| --- | --- |
| `npm test` | Run backend unit and integration tests (Vitest) |
| `npm run test:watch` | Watch-mode tests |
| `npm run typecheck` | Typecheck backend and frontend |
| `npm run build` | Compile backend to `backend/dist` and build frontend to `frontend/dist` |
| `npm run dev:backend` / `npm run dev:frontend` | Start one side only |

### Configuration

Environment variables (all optional):

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | API port; the Vite proxy follows this value |
| `HOST` | `127.0.0.1` | API bind address |
| `LOG_LEVEL` | `info` | Pino log level |
| `CONFIGVAULT_DATA_DIR` | `backend/data` | Directory for the JSONL files |

Example:

```bash
PORT=3100 CONFIGVAULT_DATA_DIR=/tmp/configvault-data npm run dev
```

## Quick start

1. Open http://127.0.0.1:5173.
2. Register an application, for example `checkout-api`.
3. In **Save configuration snapshot**, keep the synthetic JSON example, choose `development` and click **Save snapshot**.
4. Change the environment to `staging`, edit a couple of values (e.g. `database.host`) and save a second snapshot.
5. Open **Compare**, select the two snapshots and review the highlighted added / removed / modified keys.
6. Restart the API. The snapshots are still present.

The same flow via HTTP:

```bash
APP_ID=$(curl -s -X POST http://127.0.0.1:3000/api/applications \
  -H 'content-type: application/json' \
  -d '{"name":"checkout-api","description":"Synthetic service"}' | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).id')

curl -s -X POST http://127.0.0.1:3000/api/configurations \
  -H 'content-type: application/json' \
  -d "{\"applicationId\":\"$APP_ID\",\"environment\":\"development\",\"config\":{\"database\":{\"host\":\"db.local\",\"port\":5432},\"features\":{\"beta\":true},\"apiKey\":\"sk-example-only\"}}"

curl -s -X POST http://127.0.0.1:3000/api/configurations \
  -H 'content-type: application/json' \
  -d "{\"applicationId\":\"$APP_ID\",\"environment\":\"staging\",\"config\":{\"database\":{\"host\":\"db.staging\",\"port\":5432},\"features\":{\"beta\":false},\"apiKey\":\"sk-example-other\"}}"

curl -s http://127.0.0.1:3000/api/stats
```

## API endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health` | Liveness + service version |
| `POST` | `/api/applications` | Register `{ name, description? }` → `201` with the application |
| `GET` | `/api/applications` | List applications |
| `POST` | `/api/configurations` | Save `{ applicationId, environment, config }` → `201` with the snapshot |
| `GET` | `/api/configurations` | List snapshots; optional `?applicationId=` and `?environment=` filters |
| `GET` | `/api/configurations/:id` | Retrieve one snapshot |
| `POST` | `/api/configurations/compare` | Compare `{ fromId, toId }` → summary + changes |
| `GET` | `/api/stats` | Counts of applications, snapshots, environments and unique keys |

Error responses are JSON: `{ error, message }`, with `details: [{ path, message }]` for Zod validation failures. Common statuses are `400` (invalid input / invalid comparison), `404` (unknown application or snapshot) and `409` (duplicate application name).

Comparison response shape:

```json
{
  "from": { "id": "…", "applicationId": "…", "environment": "development", "createdAt": "…" },
  "to": { "id": "…", "applicationId": "…", "environment": "staging", "createdAt": "…" },
  "summary": { "added": 1, "removed": 0, "modified": 2, "unchanged": 3, "totalKeys": 6 },
  "changes": [
    { "key": "database.host", "type": "modified", "from": "db.local", "to": "db.staging" },
    { "key": "logging.format", "type": "added", "to": "json" }
  ]
}
```

## Data model and comparison rules

Configuration data is a nested JSON object. Values may be strings, numbers, booleans, `null`, arrays or nested objects. Comparison flattens nested objects into dot-separated leaf keys (`database.pool.max`), so:

- objects are compared leaf by leaf;
- arrays are treated as single atomic values (order matters);
- object key order does not matter;
- environment names are normalized to lowercase;
- the two snapshots must belong to the same application.

## Storage and safety

- Records are appended to `backend/data/applications.jsonl` and `backend/data/configurations.jsonl` (one JSON object per line). Malformed lines are skipped with a warning.
- Persistence sits behind the `Store` interface in `backend/src/storage/Store.ts`; `JsonlFileStore` is the current implementation. Routes never touch files directly.
- Only synthetic configuration data should be used. No real credentials, production files or cloud services are involved.
- Values with sensitive-looking keys (`password`, `apiKey`, `token`, `secret`, `credentials`, `connectionString`, `auth`, …) and well-known secret value shapes (e.g. `sk-…`, JWTs) are replaced with `[REDACTED]` **before** storage, logging and API responses. Logs contain only metadata (IDs, environments, key counts and redacted path names). Redaction is a heuristic safety net, not a security boundary.
- Redacted keys appear identical in comparisons.

## Project structure

```
backend/
  src/
    app.ts, server.ts, config.ts, models.ts, schemas.ts
    compare.ts (flatten + diff), redact.ts, errors.ts, static.ts
    routes/            HTTP handlers
    storage/           Store interface + JSONL implementation
  test/                Vitest unit and integration tests
frontend/
  src/
    api.ts, types.ts, utils.ts, App.tsx
    components/        dashboard, detail, compare, config tree, UI primitives
scripts/dev.mjs        starts backend and frontend together
```

## Current limitations

This is a deliberately small first milestone. Not implemented:

- source-code scanning, configuration key discovery or dependency graphs;
- impact analysis, change risk scoring or rollback;
- authentication, authorization, multi-user workspaces or remote/cloud storage;
- configuration version history, tagging or merging (snapshots are immutable append-only records);
- comparison across different applications;
- search, pagination and large-dataset optimization;
- encryption of stored config data; the entire JSONL files are local plaintext apart from value redaction;
- robust multi-process concurrent writes (writes are serialized within one server process);
- nuanced secret detection based on entropy (only key names and known value shapes are detected).

Advanced parsing, dependency discovery, graph analysis, impact and rollback are planned for later phases.
