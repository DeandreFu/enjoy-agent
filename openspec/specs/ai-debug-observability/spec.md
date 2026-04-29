# ai-debug-observability Specification

## Purpose

TBD - created by archiving change ai-debug-harness. Update Purpose after archive.

## Requirements

### Requirement: Unified NDJSON log substrate

The system SHALL emit all developer-mode logs from every component (Electron main, Electron renderer, agent worker, api-gateway, LiveKit container, Whisper API, Fish Speech API, doctor, and harness) as newline-delimited JSON files written to `.debug/logs/<runId>/<source>.ndjson`, where `<source>` is one of `main`, `renderer`, `agent`, `api-gateway`, `livekit`, `whisper-api`, `fish-speech-api`, `doctor`, `harness`, or `chromium`. Every line SHALL be a valid JSON object with at minimum the fields `ts` (ISO-8601 string), `level` (`debug|info|warn|error`), `source`, `runId`, and `event` (dotted namespace identifier). Optional fields include `correlationId` (the LiveKit room name when applicable) and `payload` (any further structured data).

#### Scenario: Run produces one directory per invocation

- **WHEN** the harness is invoked with a freshly generated `DEBUG_RUN_ID`
- **THEN** a directory `.debug/logs/<runId>/` is created before any process emits its first log line
- **AND** every component appends to its own file inside that directory
- **AND** lines from different processes never share a file

#### Scenario: Every line is valid NDJSON with required fields

- **WHEN** any process emits a log line
- **THEN** the line parses as JSON
- **AND** the parsed object contains `ts`, `level`, `source`, `runId`, and `event` as non-empty strings

#### Scenario: Logs are absent in production builds

- **WHEN** `NODE_ENV === "production"` or `DEBUG_RUN_ID` is unset
- **THEN** no `.debug/logs/` directory is created
- **AND** the renderer console-bridge does not call `window.electronAPI.debugLog`

#### Scenario: Model service logs are collected as first-class sources

- **WHEN** a debug run starts local Whisper and Fish Speech services
- **THEN** Whisper log lines are normalized into `.debug/logs/<runId>/whisper-api.ndjson`
- **AND** Fish Speech log lines are normalized into `.debug/logs/<runId>/fish-speech-api.ndjson`
- **AND** cookbook matching can evaluate entries against both files

### Requirement: Renderer console bridge over contextBridge

The Electron renderer SHALL forward `console.log`, `console.warn`,
`console.error`, `window.onerror`, and `window.onunhandledrejection`
events to the main process via a single contextBridge function
`window.electronAPI.debugLog(level, event, payload)`. The renderer
MUST NOT import the `electron` module, `ipcRenderer`, or any
Node built-in. The main process SHALL append received entries to
`.debug/logs/<runId>/renderer.ndjson` using the unified schema.

#### Scenario: console.error in renderer reaches the file

- **WHEN** the renderer executes `console.error("BUNDLE collision")`
  during a debug run
- **THEN** within 200 ms a line appears in
  `.debug/logs/<runId>/renderer.ndjson`
- **AND** that line has `level === "error"`,
  `event === "renderer.console.error"`, and
  `payload.text === "BUNDLE collision"`

#### Scenario: Bridge respects contextIsolation

- **WHEN** the preload script registers `debugLog`
- **THEN** the function is exposed via `contextBridge.exposeInMainWorld`
  on the `electronAPI` namespace
- **AND** the renderer source contains no import of `electron` or
  `ipcRenderer`

#### Scenario: Bridge failure does not break the renderer

- **WHEN** the IPC bridge call throws (e.g. main process died)
- **THEN** the original `console.error` is still invoked first
- **AND** the renderer continues running

### Requirement: Sensitive value redaction

Before writing any log line to disk, the main-process sink SHALL
redact tokens, passwords, and Supabase keys. Any string in the
payload matching the regex `eyJ[A-Za-z0-9_-]{20,}` (JWT shape) SHALL
be replaced with `"[REDACTED:JWT]"`. Any object key matching
`/^(token|password|secret|apiKey|anonKey)$/i` SHALL have its value
replaced with `"[REDACTED]"` regardless of value type.

#### Scenario: JWT in renderer error is redacted

- **WHEN** the renderer logs `{ token: "eyJabc...verylongstring" }`
- **THEN** the on-disk line shows `"token": "[REDACTED]"`
- **AND** the literal JWT substring does not appear in the file

#### Scenario: Nested secret keys are redacted

- **WHEN** payload is `{ user: { apiKey: "abc123" } }`
- **THEN** the on-disk line shows `"apiKey": "[REDACTED]"` while
  preserving the `user` wrapper object

### Requirement: Correlation IDs propagate across components

The system SHALL propagate a single `correlationId` (the LiveKit
room name) across every component that participates in a session.
When a room is created or joined by any component, that component
MUST emit a log entry with `correlationId` set to the room name,
and all subsequent room-scoped events from that component MUST
repeat the same `correlationId` until the room is closed.

#### Scenario: Renderer connect carries correlationId to main and agent

- **WHEN** the renderer connects to room `desktop:abc-123`
- **THEN** the next renderer log entry has
  `correlationId === "desktop:abc-123"`
- **AND** the agent worker log entry for the matching dispatched job
  has `correlationId === "desktop:abc-123"`
- **AND** a single `jq 'select(.correlationId == "desktop:abc-123")'`
  over all NDJSON files in the run directory yields the union of
  events from both components

### Requirement: Run cleanup utility

The system SHALL provide a `pnpm debug:clean` command that removes
all `.debug/logs/<runId>/` and `.debug/runs/<runId>/` directories
older than 7 days, and that prints a summary of removed paths to
stdout in the same NDJSON schema (`source: "harness"`).

#### Scenario: Clean removes only old directories

- **WHEN** `.debug/logs/` contains directories with mtimes 1 day,
  3 days, and 30 days old
- **AND** the developer runs `pnpm debug:clean`
- **THEN** only the 30-days-old directory is removed
- **AND** stdout contains a line with `event: "harness.clean.removed"`
  and `payload.path` matching the removed directory

### Requirement: Report ROI metrics

After every debug run, `report.json` SHALL include ROI-oriented metrics for AI-agent evaluation. These metrics SHALL include preflight duration, reproduction duration, log-scan duration, total duration, doctor mode, whether doctor was cached, first failing source when known, unmatched error count, matched cookbook count, and iteration metadata when available.

#### Scenario: Passing run records timing metrics

- **WHEN** `pnpm debug:e2e` exits successfully
- **THEN** `.debug/runs/<runId>/report.json` contains ROI metrics with non-negative durations for preflight, reproduction, log scan, and total run time
- **AND** it records the doctor mode used for the run

#### Scenario: Failed run records diagnostic effort

- **WHEN** a debug run fails during log scanning
- **THEN** `report.json` records the first failing source when it can be determined
- **AND** it records the unmatched error count and matched cookbook count
