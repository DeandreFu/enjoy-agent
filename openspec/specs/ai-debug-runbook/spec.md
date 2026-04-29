# ai-debug-runbook Specification

## Purpose

TBD - created by archiving change ai-debug-harness. Update Purpose after archive.

## Requirements

### Requirement: Doctor preflight command

The system SHALL provide `pnpm debug:doctor` that runs a sequence of
preflight checks and writes one NDJSON line per check to
`.debug/logs/<runId>/doctor.ndjson` and to stdout, with each line
shaped as `{ ts, level, source: "doctor", runId, event:
"doctor.check", payload: { name, ok, hint? } }`. Required checks
SHALL include at minimum: Docker daemon reachable, LiveKit container
running with `node_ip: 127.0.0.1`, api-gateway reachable on
`http://localhost:3010`, agent worker registered within the last 60
seconds, Supabase URL reachable, GPU detected via `nvidia-smi`,
TCP ports 7880 / 5173 / 3010 either free or owned by our containers,
and required env files present (`apps/desktop-app/.env.local`,
`services/api-gateway/.env`, `services/agent/.env`).

#### Scenario: All checks pass

- **WHEN** the developer runs `pnpm debug:doctor` on a clean machine
- **THEN** every emitted check line has `payload.ok === true`
- **AND** the process exits with status 0

#### Scenario: A failing check exposes a hint

- **WHEN** the LiveKit container is stopped
- **AND** `pnpm debug:doctor` is run
- **THEN** the corresponding line has `payload.ok === false`
- **AND** `payload.hint` contains an actionable fix command (e.g.
  `docker compose up -d livekit`)
- **AND** the process exits with a non-zero status

### Requirement: Repro and bisect commands

The system SHALL provide `pnpm debug:repro -- <scenario>` that runs
a single named scenario from the harness without the full e2e suite,
preserving the same NDJSON output and report shape, and `pnpm
debug:bisect -- <commit-range>` that runs `debug:e2e` for each
commit in the range using `git bisect run` semantics, returning the
first failing commit on stdout.

#### Scenario: Repro a single scenario

- **WHEN** the developer runs `pnpm debug:repro -- voice-chat-happy-path`
- **THEN** only the named scenario executes
- **AND** the run directory and report.json are produced as in
  `debug:e2e`

#### Scenario: Bisect identifies a regression commit

- **WHEN** the developer runs `pnpm debug:bisect -- HEAD~5..HEAD`
- **AND** commit `HEAD~3` introduces a renderer error matched by an
  existing cookbook entry
- **THEN** stdout's final line contains the SHA of `HEAD~3`
- **AND** that commit's run directory remains under `.debug/runs/`

### Requirement: Machine-readable cookbook

The system SHALL maintain `docs/debug/cookbook.md` as a sequence of
entries, each opening with a YAML frontmatter block containing the
fields `id` (kebab-case), `symptom_jq` (a jq expression that returns
truthy when the symptom is present), `sources` (array of NDJSON
source names), `likely_cause` (one sentence), `fix_pattern` (one
sentence with a code-pointer), and `verified_in_run` (a `runId`
or `null`). Body content below the frontmatter is freeform Markdown
explaining context.

#### Scenario: Cookbook entry locates a known failure

- **GIVEN** a cookbook entry with
  `symptom_jq: '.event=="renderer.console.error" and (.payload.text|contains("BUNDLE"))'`
- **WHEN** an AI coding agent runs that jq expression against
  `.debug/logs/<runId>/renderer.ndjson`
- **AND** the file contains a matching error line
- **THEN** the agent obtains the entry's `likely_cause` and
  `fix_pattern` without further search

#### Scenario: New entries are auto-appended on recurring failures

- **WHEN** the harness detects an error log signature that matches no
  existing cookbook entry across two distinct runs in the same week
- **THEN** an entry is appended to `cookbook.md` with `verified: false`
- **AND** the entry's `likely_cause` is left blank for human review

### Requirement: Run summary for AI agent consumption

After every `debug:e2e` invocation the harness SHALL print to stdout
a final NDJSON line with `event: "harness.run.summary"` and a
`payload` object containing `runId`, `status` (`pass|fail`),
`failedAt` (string or null), `reportPath`, and
`matchedCookbookIds` (array of cookbook entry ids whose `symptom_jq`
matched any line in any NDJSON file from the run).

#### Scenario: Failed run exposes matching cookbook ids

- **WHEN** a run fails because of the BUNDLE PT=111 issue
- **AND** a cookbook entry `bundle-pt111-collision` matches the
  renderer error line
- **THEN** the final summary line contains
  `payload.matchedCookbookIds: ["bundle-pt111-collision"]`
- **AND** the AI agent can read the cookbook entry and apply its
  `fix_pattern` mechanically

### Requirement: Documentation living in `blogs/ai-coding-agent-debug-system/`

The repository SHALL contain a transferable engineering document at
`blogs/ai-coding-agent-debug-system/README.md` that describes the
NDJSON schema, the harness lifecycle, the renderer-bridge security
model, and the cookbook format with full examples. The document
SHALL be updated as part of any change that adds a new cookbook
entry, modifies the NDJSON schema, or changes a `pnpm debug:*`
command's contract. The document SHALL include a "Case Studies"
section that records every harness-driven debug session conducted on
this project, with the runId, the symptom log line, the cookbook
entry that matched (or `null` if it was a new entry), and the
landing commit SHA.

#### Scenario: Adding a cookbook entry updates the document

- **WHEN** a developer or AI agent adds a new cookbook entry
- **THEN** the same change set updates the
  `blogs/ai-coding-agent-debug-system/README.md` Case Studies section
  with the corresponding runId and SHA
- **AND** the change set passes `pnpm typecheck` and `pnpm test`

#### Scenario: Document is self-contained for reuse

- **WHEN** an external developer copies
  `blogs/ai-coding-agent-debug-system/` into a new monorepo
- **THEN** the document references no project-specific path that the
  reader cannot map by inspection
- **AND** every code snippet is annotated with its target file path
  inside the new repo

### Requirement: Tiered freshness-aware doctor preflight

The system SHALL support doctor preflight modes for `full`, `voice`, and `quick` checks while preserving `pnpm debug:doctor` as the full preflight. The doctor SHALL write the latest successful result to `.debug/state/doctor-latest.json` with the checked timestamp, mode, command version, relevant input hashes, and per-check outcomes. Debug commands MAY reuse a recent successful doctor result only when the requested mode is covered by the cached mode and the relevant input hashes still match.

#### Scenario: Full doctor preserves current behavior

- **WHEN** the developer runs `pnpm debug:doctor`
- **THEN** the full doctor check set executes
- **AND** the process exits with status 0 only when every full check passes
- **AND** `.debug/state/doctor-latest.json` records a successful `full` mode result

#### Scenario: Quick doctor reuses fresh full result

- **GIVEN** `.debug/state/doctor-latest.json` contains a successful `full` result from the freshness window
- **AND** the relevant input hashes still match
- **WHEN** a debug command requests `quick` preflight
- **THEN** the command records that doctor was reused from cache
- **AND** it does not rerun the full check set

#### Scenario: Stale doctor cache is ignored

- **GIVEN** `.debug/state/doctor-latest.json` is older than the configured freshness window
- **WHEN** a debug command requests preflight
- **THEN** the required doctor mode executes again
- **AND** the report records the cache as stale

### Requirement: TTS list-response cookbook coverage

The debug runbook SHALL include a cookbook entry for TTS stalls caused by long, list-shaped, or digit-heavy spoken content after a desktop tool call. The entry SHALL match agent or model-service log evidence for stalled TTS output and SHALL point to the fix pattern of shaping tool results into short speech-ready summaries before they reach TTS.

#### Scenario: Known TTS stall maps to cookbook entry

- **WHEN** a debug run contains `TTS stream stalled after producing audio`
- **AND** the same run contains Fish Speech evidence of multi-segment or high-token synthesis for a list-like response
- **THEN** cookbook matching returns the TTS list-response entry id
- **AND** the entry's fix pattern names the tool-boundary speech-summary approach
