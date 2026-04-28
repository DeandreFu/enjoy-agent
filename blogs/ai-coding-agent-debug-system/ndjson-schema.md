# NDJSON Schema Reference

Every line emitted by the AI debug harness — by every source — conforms to the
zod schema in [scripts/debug/log-schema.ts](../../scripts/debug/log-schema.ts).

## Envelope

```ts
type LogLine = {
  ts: string; // ISO-8601, always UTC
  level: "debug" | "info" | "warn" | "error";
  source:
    | "main"
    | "renderer"
    | "agent"
    | "api-gateway"
    | "livekit"
    | "whisper-api"
    | "fish-speech-api"
    | "chromium"
    | "harness"
    | "doctor";
  runId: string; // ULID, shared across all sources of one run
  event: string; // dotted namespace, see "Event catalog" below
  correlationId?: string;
  payload?: unknown; // already redacted (see redact.ts)
};
```

Files written to `.debug/logs/<runId>/<source>.ndjson`. Reports in
`.debug/runs/<runId>/report.json`.

## Event catalog

### `harness.*` (run orchestration)

| event                   | level | payload                                                                                                                      |
| ----------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------- |
| `harness.run.start`     | info  | `{ runId, scenario?: string }`                                                                                               |
| `harness.run.summary`   | info  | `{ runId, status: "pass" \| "fail", failedAt: string \| null, reportPath, matchedCookbookIds: string[], scenario?: string }` |
| `harness.clean.removed` | info  | `{ runId, ageDays }`                                                                                                         |
| `harness.clean.summary` | info  | `{ removed: number }`                                                                                                        |

### `doctor.*` (preflight checks)

| event            | level       | payload                                                         |
| ---------------- | ----------- | --------------------------------------------------------------- |
| `doctor.check`   | info\|error | `{ name, ok: boolean, hint?: string }`                          |
| `doctor.summary` | info        | `{ mode: "full" \| "voice" \| "quick", passed, failed, total }` |

`name` is one of: `docker-daemon`, `livekit-container`, `livekit-node-ip`,
`api-gateway-health`, `supabase-reachable`, `gpu-detected`,
`port-7880-free-or-ours`, `port-5173-free-or-ours`, `port-3010-free-or-ours`,
`env-files-present`.

Successful doctor runs write `.debug/state/doctor-latest.json` with
`checkedAt`, `mode`, `commandVersion`, `inputHash`, `ok`, and `checks`.

### `main.*` (Electron main process)

| event          | level | payload                                          |
| -------------- | ----- | ------------------------------------------------ |
| `main.started` | info  | _(none)_ — smoke check written by the log bridge |

### `renderer.*` (Electron renderer, via console-bridge → preload IPC)

| event                         | level | payload                                |
| ----------------------------- | ----- | -------------------------------------- |
| `renderer.bridge.installed`   | info  | `{ href }` — smoke check               |
| `renderer.console.log`        | info  | `{ text, args }`                       |
| `renderer.console.info`       | info  | `{ text, args }`                       |
| `renderer.console.warn`       | warn  | `{ text, args }`                       |
| `renderer.console.error`      | error | `{ text, args }`                       |
| `renderer.console.debug`      | debug | `{ text, args }`                       |
| `renderer.window.error`       | error | `{ message, filename, lineno, colno }` |
| `renderer.unhandledrejection` | error | `{ reason }`                           |

### `agent.*` (services/agent worker)

Emitted via the Pino → NDJSON sink in
[services/agent/src/lib/debug-sink.ts](../../services/agent/src/lib/debug-sink.ts)
when `process.env.DEBUG_RUN_ID` is set. Event names track the agent's own
log message values; common examples include `agent.started`,
`agent.tts.first_byte`, `agent.stt.partial`, `agent.session.connected`.

### `api-gateway.*`

Same Pino bridge, written when `DEBUG_RUN_ID` is set. Common events:
`api-gateway.token.signed`, `api-gateway.bridge.session.created`.

### `livekit.*`

Produced by [scripts/debug/collect-livekit-logs.ts](../../scripts/debug/collect-livekit-logs.ts)
which tails `docker logs enjoy-agent-livekit-1` and normalises each line.

| event          | level             | payload                               |
| -------------- | ----------------- | ------------------------------------- |
| `livekit.line` | info\|warn\|error | `{ text }` — original docker log line |

### `whisper-api.*` and `fish-speech-api.*`

Produced by Docker service collectors during debug runs. JSON service logs
preserve their event/message fields; plain text lines use `<source>.line`.

| event                   | level             | payload                                   |
| ----------------------- | ----------------- | ----------------------------------------- |
| `whisper-api.line`      | info\|warn\|error | `{ text }` — original service log line    |
| `fish-speech-api.line`  | info\|warn\|error | `{ text }` — original service log line    |
| `fish-speech-api.tts.*` | info\|warn\|error | Service-specific TTS timing or stall data |

## Report ROI fields

Every `report.json` includes `roi`:

```ts
type RoiMetrics = {
  preflightDurationMs: number;
  reproductionDurationMs: number;
  scanDurationMs: number;
  totalDurationMs: number;
  doctorMode: "full" | "voice" | "quick";
  doctorCacheStatus:
    | "fresh"
    | "missing"
    | "invalid"
    | "failed"
    | "stale"
    | "mode-uncovered"
    | "input-changed"
    | "run";
  doctorCached: boolean;
  firstFailingSource: string | null;
  unmatchedErrorCount: number;
  matchedCookbookCount: number;
  iteration: { runId: string; scenario: string | null; attempt: number | null };
};
```

### `chromium.*`

Captured from the Electron child process stderr by the debug E2E harness.

| event             | level       | payload            |
| ----------------- | ----------- | ------------------ |
| `chromium.stderr` | warn\|error | `{ text: string }` |

## Redaction

Every payload passes through `redact()` before being written. Rules:

- JWT-shaped strings (`eyJ…` regex) are replaced with `[REDACTED:JWT]`.
- Object keys matching `/^(token|password|secret|apiKey|anonKey)$/i` have their
  values replaced with `[REDACTED]`.
- Recursion is depth-unbounded but value-preserving for everything else.

## Schema validation

Tools that read NDJSON (cookbook matcher, scan-errors) parse each line through
`LogLineSchema.safeParse`. Lines that fail validation are silently skipped, so
adding a new field is backward-compatible; removing or renaming an existing
field is not.
