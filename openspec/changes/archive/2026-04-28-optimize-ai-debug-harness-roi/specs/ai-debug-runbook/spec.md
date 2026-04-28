## ADDED Requirements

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
