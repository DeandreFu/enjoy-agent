# ai-debug-e2e-harness Specification

## Purpose

TBD - created by archiving change ai-debug-harness. Update Purpose after archive.

## Requirements

### Requirement: Single-command end-to-end debug run

The system SHALL provide a command `pnpm debug:e2e` that, with no
human interaction, performs the following sequence: (1) generate a
new `runId`; (2) run `debug:doctor` and abort on any precondition
failure; (3) ensure required Docker services are running; (4) launch
the Electron desktop app under Playwright with deterministic fake
media; (5) execute the scripted voice-chat scenario; (6) collect all
NDJSON logs and the generated `report.json`; (7) exit with code 0
on pass and a non-zero code on fail. The command SHALL complete
within 120 seconds on the reference dev machine (Ubuntu 24, RTX 3060)
when all preconditions are met.

#### Scenario: Happy path returns exit code 0 and a pass report

- **WHEN** `pnpm debug:e2e` is invoked on a clean working tree
- **AND** all backend services are healthy
- **THEN** the command exits with status 0
- **AND** `.debug/runs/<runId>/report.json` exists with
  `summary.status === "pass"` and at least one entry per executed step

#### Scenario: Doctor failure short-circuits the run

- **WHEN** `pnpm debug:e2e` is invoked
- **AND** the LiveKit container is not running
- **THEN** the command exits with a non-zero code within 5 seconds
- **AND** `report.json` contains `summary.status === "fail"` and
  `summary.failedAt === "doctor"`
- **AND** Playwright was never launched

### Requirement: Deterministic synthetic media injection

The Playwright Electron driver SHALL launch Chromium with the flags
`--use-fake-ui-for-media-stream` and
`--use-file-for-fake-audio-capture=<path>` pointing at a checked-in
WAV fixture (`apps/desktop-app/src/e2e/fixtures/utterance.wav`,
16 kHz mono PCM_S16LE). The harness SHALL verify the WAV format with
`ffprobe` before each run and fail fast if it does not match.

#### Scenario: WAV format mismatch aborts the run

- **WHEN** the fixture WAV is replaced with an MP3 file
- **AND** `pnpm debug:e2e` is invoked
- **THEN** the command exits with a non-zero code before launching
  Electron
- **AND** the failure log line carries `event: "harness.fixture.invalid"`
  with payload describing the format mismatch

#### Scenario: getUserMedia returns the fake source automatically

- **WHEN** the renderer calls `navigator.mediaDevices.getUserMedia({ audio: true })`
  during a debug run
- **THEN** the call resolves without an OS or in-app permission prompt
- **AND** the resulting MediaStream's audio track has `label`
  containing `"Fake"` (Chromium's marker for synthetic capture)

### Requirement: Permission flow shares production code path

The Electron main process SHALL register exactly one
`setPermissionRequestHandler` function whose code path is identical
in debug and production builds. When `DEBUG_FAKE_MEDIA=1` is set
the handler MUST grant `media` permissions deterministically via an
additional branch inside the same handler; the harness MUST NOT
replace, wrap, or remove the production handler.

#### Scenario: Production permission handler is exercised in debug

- **WHEN** the harness launches Electron with `DEBUG_FAKE_MEDIA=1`
- **THEN** the same handler function (by reference identity) registers
  on `session.defaultSession`
- **AND** a `media` request is granted
- **AND** a non-media request (e.g. `notifications`) is denied as in
  production

### Requirement: Scripted voice-chat scenario

The harness SHALL include a Playwright spec
`apps/desktop-app/src/e2e/debug/voice-chat-happy-path.spec.ts` that
performs: launch Electron, sign in with seeded test credentials,
land on the dashboard, open the voice session page, click Connect,
wait for `room.connected` event in `renderer.ndjson`, wait for the
agent's first TTS frame in `agent.ndjson`, and assert no error-level
entries appeared in any NDJSON during the run.

#### Scenario: All seven scripted milestones are recorded

- **WHEN** the spec runs to completion successfully
- **THEN** `report.json` lists exactly the steps `electron-launch`,
  `auth-sign-in`, `dashboard-load`, `voice-session-open`,
  `room-connect`, `mic-publish`, `agent-tts-first-frame`
- **AND** each step has a `passed: true` flag and a `durationMs` value

#### Scenario: An error-level log fails the run even if assertions pass

- **WHEN** the renderer emits a single `level: "error"` log entry
- **AND** all other assertions pass
- **THEN** `summary.status === "fail"`
- **AND** `summary.failedAt === "log-scan"`

### Requirement: Report JSON pointers reference NDJSON lines

For every step recorded in `report.json`, the harness SHALL include a
`logs` array with objects `{ source, line }` pointing at the
1-indexed line numbers in the corresponding `.debug/logs/<runId>/<source>.ndjson`
file that contributed to the step's success-or-failure decision.
This enables the AI coding agent to read evidence with `read_file`
plus a line range.

#### Scenario: A failed step exposes the offending line

- **WHEN** the `mic-publish` step fails because no `local-track-published`
  event arrives
- **THEN** the corresponding step entry in `report.json` has
  `passed: false`
- **AND** `logs` contains at least one entry pointing at a renderer
  error line in `renderer.ndjson` whose contents match the failure cause

### Requirement: Desktop file-list voice repro scenario

The harness SHALL provide a named repro scenario `desktop-list-files-voice` that exercises desktop file listing through the voice-agent path. The scenario SHALL use deterministic fixture data or a controlled temporary workspace rather than the developer's private real desktop contents. It SHALL validate that the desktop tool result is converted into a short speech-ready response before TTS and that the run report captures enough evidence to diagnose TTS stalls.

#### Scenario: Repro executes only the desktop file-list voice path

- **WHEN** the developer runs `pnpm debug:repro -- desktop-list-files-voice`
- **THEN** only the desktop file-list voice scenario executes
- **AND** `.debug/runs/<runId>/report.json` is produced with the same summary shape as `debug:e2e`

#### Scenario: Speech-shaped tool result reaches TTS

- **WHEN** the scenario asks the agent to list desktop files
- **THEN** the desktop tool call returns bounded fixture metadata
- **AND** the agent response sent toward TTS is a short speech-ready summary rather than a numbered file list
- **AND** the report records evidence for the tool call and TTS first audio output

#### Scenario: List-shaped TTS stall fails with cookbook evidence

- **WHEN** the scenario produces a long numbered or digit-heavy spoken list
- **AND** the agent or Fish Speech logs show stalled TTS output
- **THEN** the run fails at log scan or TTS validation
- **AND** `matchedCookbookIds` includes the TTS list-response cookbook entry

### Requirement: Voice interaction foundation repro scenarios

The debug harness SHALL provide deterministic repro scenarios for confidence gating, premature execution prevention, interruption, and speech-shaped long results.

#### Scenario: Low-confidence transcript blocks execution

- **WHEN** the debug scenario injects a low-confidence transcript for a desktop command
- **THEN** the run report shows a clarification event
- **AND** no LLM planning or desktop tool call is recorded for the unconfirmed transcript

#### Scenario: Hesitant utterance does not execute early

- **WHEN** the debug scenario simulates a user pausing during an incomplete desktop command
- **THEN** the run report shows a Holding state before any tool call
- **AND** no broad desktop tool call is recorded before the command becomes complete

#### Scenario: User interruption cancels assistant speech

- **WHEN** the debug scenario injects user speech during assistant TTS playback
- **THEN** the run report shows interruption handling
- **AND** the stale assistant output is not treated as the final active response after VAD-confirmed interruption

#### Scenario: Long tool result is speech-shaped

- **WHEN** the debug scenario asks the agent to list many files from a controlled fixture workspace
- **THEN** the response sent toward TTS is a concise summary rather than an unbounded list
- **AND** the full bounded tool result remains available in report evidence

### Requirement: Voice foundation report evidence

The debug harness SHALL include NDJSON evidence pointers for each voice foundation repro milestone.

#### Scenario: Repro milestone includes log pointers

- **WHEN** a voice foundation repro scenario completes or fails
- **THEN** `report.json` includes source and line pointers to the NDJSON entries that prove the milestone result
