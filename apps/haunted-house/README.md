# Haunted House

A demo of the Coven library. A small TypeScript project ("the mansion") has six utility files. Three of them contain a planted bug, shown as a ghost 👻 on a map of rooms. Clicking a ghost starts an exorcism: three Coven agents (Diagnoser, Fixer, Verifier) diagnose the bug, propose a fix and vote on it. If the fix passes the file's tests and the vote approves, the file is overwritten and the ghost disappears. Events stream live to the browser over SSE and can be replayed afterwards.

The demo works without any API key: without `LLM_API_KEY` the server uses `MockProvider` with scripted responses.

## Prerequisites

- Node.js and npm (verified with Node 26.4)
- bash (for `reset.sh`)

## Install

The server gets its dependencies (Express, `vite-node`, `@coven/coven`, ...) from the root npm workspace, so install from the repository root:

```bash
npm install
```

The client and the sample project have their own `package.json` files and need their own install:

```bash
npm install --prefix apps/haunted-house/client
npm install --prefix apps/haunted-house/sample-project
```

Do not run `npm install` inside `apps/haunted-house/server`: it depends on the workspace package `@coven/coven`, which is not on the npm registry.

## Run

Start the Scanner Server (port 3001 by default):

```bash
cd apps/haunted-house/server
npm start            # or: npm run dev   (restarts on file changes)
```

Both scripts run `vite-node index.ts`. The server finds the sample project relative to its own location, so the working directory does not matter. From the repository root you can also run:

```bash
SCANNER_PORT=3001 node_modules/.bin/vite-node apps/haunted-house/server/index.ts
```

Start the Mansion Map client in a second terminal:

```bash
cd apps/haunted-house/client
npm run dev          # http://localhost:5173
```

Open http://localhost:5173. Production build of the client: `npm run build` (output in `client/dist`).

### Demo without an API key (MockProvider)

Start the server with no `LLM_API_KEY`. The startup log shows:

```
Using MockProvider for LLM calls (no LLM_API_KEY set; demo mode)
Scanner Server started on port 3001
```

Scripted responses exist for the three planted bugs, so every exorcism succeeds.

### With a real LLM

Set `LLM_API_KEY`, `LLM_BASE_URL` and `LLM_MODEL` (any OpenAI-compatible endpoint). All three are required:

```bash
cd apps/haunted-house/server
LLM_API_KEY=sk-... LLM_BASE_URL=https://api.openai.com/v1 LLM_MODEL=gpt-4 npm start
```

Startup log (the API key is never printed):

```
Using LLMProvider for LLM calls (model: gpt-4, base URL: https://api.openai.com/v1)
```

If `LLM_API_KEY` is set but `LLM_BASE_URL` or `LLM_MODEL` is missing, the server prints a warning naming the missing variables and falls back to `MockProvider`:

```
Failed to initialize LLMProvider: Missing required environment variables: LLM_BASE_URL, LLM_MODEL
Using MockProvider for LLM calls (LLM_API_KEY is set but the LLM configuration is incomplete; fell back to demo mode)
```

Note: the scripted `MockProvider` is only wired up for the demo flow; with a real LLM, results depend on the model.

## Environment variables

Copy `.env.example` to `.env` (in `apps/haunted-house/` or in the directory you start the server from). Variables already set in the shell take precedence.

| Variable | Read by | Default | Description |
| --- | --- | --- | --- |
| `LLM_API_KEY` | server | unset | If set (and non-empty), use `LLMProvider`. If unset, use `MockProvider`. |
| `LLM_BASE_URL` | server | none | OpenAI-compatible base URL. Required when `LLM_API_KEY` is set. |
| `LLM_MODEL` | server | none | Model name. Required when `LLM_API_KEY` is set. |
| `SCANNER_PORT` | server | `3001` | Port the Scanner Server listens on. |
| `CORS_ORIGIN` | server | `*` | Allowed CORS origin. |
| `PORT` | client (Vite dev server) | `5173` | Dev server port. |
| `VITE_SCANNER_URL` | client (build time) | `http://localhost:3001` | Scanner Server URL. Set it if you change `SCANNER_PORT`. |
| `HH_INTEGRATION` | server tests | unset | `1` selects the integration suite (set by `npm run test:integration`). |

## The planted bugs

| File | Function | Bug |
| --- | --- | --- |
| `utility3.ts` | `findMaxValue` | Uses `<` instead of `>`, so it returns the minimum. |
| `utility5.ts` | `countOccurrences` | Off-by-one in the returned count. |
| `utility6.ts` | `allEven` | Uses `\|\|` instead of `&&` in the check, so it always passes. |

`utility1.ts`, `utility2.ts` and `utility4.ts` are correct.

### Reset

An approved exorcism overwrites the file in `sample-project/src/`. To bring the bugs back:

```bash
bash apps/haunted-house/sample-project/reset.sh
```

The script restores the files from `sample-project/.original-buggy/` and verifies SHA-256 checksums against `SHA256SUMS`. It works from any directory. Reload the page afterwards to see the ghosts again. Exorcism replay logs are kept in server memory and are lost when the server restarts.

## Tests

```bash
# Server unit tests
cd apps/haunted-house/server && npx vitest run

# Server integration test: starts the real server with MockProvider and
# exorcises all three bugs against the real sample project (about 30 s).
# It restores the sample files afterwards. Run it on its own, not at the same time as other suites that exercise the real sample project.
cd apps/haunted-house/server && npm run test:integration

# Client tests and build
cd apps/haunted-house/client && npm test
cd apps/haunted-house/client && npm run build

# reset.sh test (works in a temp copy, does not touch src/)
cd apps/haunted-house/sample-project && npm run test:reset

# Sample project's own tests: 3 files fail by design (the planted bugs)
cd apps/haunted-house/sample-project && npm test
```

## Project layout

```
apps/haunted-house/
  .env.example
  client/            React + Vite "Mansion Map" (grid of rooms, séance log, replay)
    src/api/         Scanner Server API calls and SSE
    src/components/  MansionGrid, RoomCard, SeanceLog, replay controls
    src/hooks/       useRooms, SSE and replay hooks
  server/            Express "Scanner Server"
    index.ts         app setup and startup
    src/routes/      /rooms, /exorcise/:filename, /events, /log
    src/lib/         provider selection, exorcism workflow, Coven setup,
                     mock responses, SSE manager, replay log store
    __tests__/       unit tests; __tests__/integration/ full-workflow test
  sample-project/    the mansion: src/utility1-6.ts, src/__tests__/, reset.sh,
                     .original-buggy/ (reference copies + SHA256SUMS)
```

Server endpoints: `GET /health`, `GET /rooms`, `POST /exorcise/:filename`, `GET /exorcise/:filename/events` (SSE), `GET /exorcise/:filename/log`.

## Known limitations

- `GET /rooms` runs the sample project's Vitest suite on every call (about 3 s), so the first page load is slow.
- After an exorcism the client refetches the room list more than once, and each refetch runs the sample project's tests (about 3 s each).
- Replay probing: the client requests `GET /exorcise/:filename/log` for each room to decide whether to show "Replay". Rooms without a log answer 404, so the browser console shows 404 errors. They are expected.
- Replay logs and exorcism state are in memory. They are lost when the server restarts.
- One exorcism per file at a time. Concurrent exorcisms of the same file are not supported.
- Requirement 5.10 was relaxed on purpose: `GET /exorcise/:filename/events` accepts a connection when no exorcism is active (the client opens the stream before the POST). Unknown filenames can still be rejected.
- Coven `error` events are relayed to the Séance Log with the raw agent error text. With a real LLM this can include provider error messages. Errors from the HTTP routes are generic.
- The ghost and replay buttons are smaller than the 44 px recommended touch target size.
- The UI has not been checked in a real browser (only jsdom component tests, a contrast check on the CSS values and a dev-server smoke test).
- `MockProvider` only has scripted answers for `utility3.ts`, `utility5.ts` and `utility6.ts`. Other files get no scripted fix.
- The server relies on the root workspace install (see Install); the client and sample project are installed separately.
- The accessibility check covered text contrast only; it was not a full audit.

## Future enhancements

- Cache the test results for `GET /rooms` and invalidate them when a file changes, so the map loads quickly.
- Refetch rooms once after an exorcism, or update the single room from the `done` event.
- Add a `GET /logs` index (or include `hasLog` in `/rooms`) so the client does not probe for logs.
- Persist replay logs to disk.
- Run exorcisms for different files concurrently and queue repeated requests for the same file.
- Redact or summarize agent errors before they reach the Séance Log.
- Enlarge the ghost and replay buttons to at least 44 px.
- Check the UI in real browsers and run a full accessibility audit.
- Let users add their own buggy files and scripted mock responses.
