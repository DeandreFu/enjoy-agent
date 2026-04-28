# AI Coding-Agent Debug System

A self-driving debug harness designed to be operated by an AI coding agent
(or a human pair) on a real LiveKit-powered voice-chat stack. The system
turns ad-hoc reproduction work into a deterministic, NDJSON-shaped feedback
loop the agent can read end-to-end.

This blog series documents the design, the schema, the cookbook format, and
case studies of bugs we resolved with it. The implementation lives at
[`scripts/debug/`](../../scripts/debug/) and the cookbook at
[`docs/debug/cookbook.md`](../../docs/debug/cookbook.md).

## Why

Local-dev debugging of a multi-process realtime stack (Electron renderer +
main, Node agent worker, Fastify gateway, LiveKit SFU, Whisper, Fish Speech)
is dominated by tab-switching: console here, container logs there, network
panel elsewhere. An AI coding agent without a uniform substrate stalls.

The harness gives the agent four guarantees:

1. **One log shape**, NDJSON, across every process — see [ndjson-schema.md](./ndjson-schema.md).
2. **One driver**, Playwright `_electron`, that always launches the app
   identically with fake-media flags so audio is reproducible.
3. **One pre-flight**, `pnpm debug:doctor`, that fails fast on misconfig
   instead of surfacing as a flaky symptom.
4. **One memory**, the cookbook, that turns every fix into a `jq` matcher
   for the next run.

## Architecture (ASCII)

```
                ┌─────────────────────┐
                │   pnpm debug:e2e    │
                │  scripts/debug/     │
                │   run-e2e.ts        │
                └──┬───────────────┬──┘
   doctor preflight│               │ playwright Electron
                   ▼               ▼
        .debug/logs/<runId>/   apps/desktop-app
        ├─ doctor.ndjson       ├─ main → main.ndjson
        ├─ main.ndjson         ├─ renderer → renderer.ndjson
        ├─ renderer.ndjson     │   (via contextBridge debugLog)
      ├─ agent.ndjson        ├─ Fastify api-gateway → api-gateway.ndjson
      ├─ api-gateway.ndjson  └─ docker logs livekit → livekit.ndjson
      ├─ livekit.ndjson
      ├─ whisper-api.ndjson
      └─ fish-speech-api.ndjson
                   │
                   ▼
        scripts/debug/scan-errors.ts ── reads cookbook ──► report.json
```

## Lifecycle of a debug run

1. Orchestrator generates `runId = ulid()` and exports `DEBUG_RUN_ID`,
   `VITE_DEBUG_RUN_ID`, `DEBUG_FAKE_MEDIA=1`.
2. Doctor runs synchronous checks. `pnpm debug:doctor` is full mode; harness
   commands may request quick mode and reuse `.debug/state/doctor-latest.json`
   when it is fresh and input hashes match. Each check emits one NDJSON line;
   non-zero exit aborts the run with `failedAt: "doctor"`.
3. Playwright launches Electron with `--use-fake-ui-for-media-stream` and
   `--use-file-for-fake-audio-capture=<utterance.wav>`. The renderer
   `console-bridge` forwards every log via `window.electronAPI.debugLog` →
   `ipcMain.on('debug:log')` → `renderer.ndjson`.
4. The agent worker and api-gateway each open their own NDJSON sink (gated
   on `DEBUG_RUN_ID`).
5. `scan-errors.ts` walks every NDJSON in the run, filters `level==="error"`,
   and whitelists any line matching a cookbook entry with `expected: true`.
6. `matchAgainstRun(runId)` runs each cookbook `symptom_jq` against each
   listed source file. Matches are written into `report.json` as
   `matchedCookbookIds`.
7. The orchestrator emits a final `harness.run.summary` line containing
   `runId`, `status`, `failedAt?`, and `matchedCookbookIds`, and writes ROI
   metrics for preflight, reproduction, scan, total duration, doctor cache
   state, first failing source, unmatched errors, cookbook matches, and
   iteration metadata.

## Named repros

`pnpm debug:repro -- desktop-list-files-voice` uses deterministic fixture file
metadata to exercise the known desktop file-list voice failure class. The report
records tool-call evidence, speech-shaped response evidence, and Fish Speech
first-output evidence. Manual audible validation is still required before
declaring real desktop voice UX complete.

## Security model

- The renderer NEVER touches the disk. All file I/O is in the main process,
  reached via `contextBridge`. The renderer's only debug surface is
  `window.electronAPI.debugLog(level, event, payload)`.
- Every payload is run through a redactor that strips JWTs (regex) and
  denylisted keys (`token|password|secret|apiKey|anonKey`). The denylist
  wins over the JWT regex.
- The harness is gated on `DEBUG_RUN_ID`. Without that env, all sinks
  short-circuit to `null` and emit nothing.

## How to port to your repo

1. Copy `scripts/debug/{paths,log-schema,redact,ndjson-sink,cookbook,scan-errors,doctor,doctor-checks,run-e2e,repro,bisect,clean}.ts`.
2. Add a `createDebugSink()` to each long-running process. Mirror the
   pattern in `services/api-gateway/src/lib/debug-sink.ts` — open lazily,
   redact, append a single JSON line per event, close on shutdown.
3. Wire a renderer console-bridge if you have one (see
   `apps/desktop-app/src/debug/console-bridge.ts`).
4. Add a `playwright.debug.config.ts` and a happy-path `*.spec.ts` that
   runs the canonical user journey under fake media.
5. Add `pnpm debug:{doctor,e2e,repro,bisect,clean}` scripts.
6. Seed `docs/debug/cookbook.md` with two or three known issues to bootstrap
   matching.

## Reading guide

- [ndjson-schema.md](./ndjson-schema.md) — every `event:` value emitted by
  every source.
- [cookbook-format.md](./cookbook-format.md) — frontmatter spec, matching
  algorithm, append rule.
- [case-studies.md](./case-studies.md) — bugs we fixed using the harness.
- [evaluation-optimization-report.md](./evaluation-optimization-report.md) —
  post-adoption ROI evaluation and optimization plan after the first real
  desktop voice bug fix.

## Skill packaging

To wrap this into a reusable skill (for any AI coding agent surface):

- **Skill metadata**: `name: ai-debug-harness`, applies-to:
  `apps/desktop-app/**`, `services/**`, `scripts/debug/**`.
- **Prompt template**: "Run `pnpm debug:doctor`. If it fails, fix the
  reported check. If it passes, run `pnpm debug:e2e`. If a step fails, read
  the failed step's `<source>.ndjson` from `.debug/logs/<runId>/`, identify
  the first `level: "error"` line, search the cookbook for a matching
  `symptom_jq`. Apply the `fix_pattern`. Re-run."
- **Loop invariant**: Every iteration must shrink the set of un-matched
  errors OR add a new cookbook entry citing the run that proved the cause.
