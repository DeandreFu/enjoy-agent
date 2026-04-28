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

| event                   | level | payload                                                                                                   |
| ----------------------- | ----- | --------------------------------------------------------------------------------------------------------- |
| `harness.run.start`     | info  | `{ runId }`                                                                                               |
| `harness.run.summary`   | info  | `{ runId, status: "pass" \| "fail", failedAt: string \| null, reportPath, matchedCookbookIds: string[] }` |
| `harness.clean.removed` | info  | `{ runId, ageDays }`                                                                                      |
| `harness.clean.summary` | info  | `{ removed: number }`                                                                                     |

### `doctor.*` (preflight checks)

| event            | level       | payload                                |
| ---------------- | ----------- | -------------------------------------- |
| `doctor.check`   | info\|error | `{ name, ok: boolean, hint?: string }` |
| `doctor.summary` | info        | `{ passed, failed, total }`            |

`name` is one of: `docker-daemon`, `livekit-container`, `livekit-node-ip`,
`api-gateway-health`, `supabase-reachable`, `gpu-detected`,
`port-7880-free-or-ours`, `port-5173-free-or-ours`, `port-3010-free-or-ours`,
`env-files-present`.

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

| event          | level             | payload                              |
| -------------- | ----------------- | ------------------------------------ |
| `livekit.line` | info\|warn\|error | `{ raw }` — original docker log line |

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
