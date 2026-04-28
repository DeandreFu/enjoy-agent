## MODIFIED Requirements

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

## ADDED Requirements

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
