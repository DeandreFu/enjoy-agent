## ADDED Requirements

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
