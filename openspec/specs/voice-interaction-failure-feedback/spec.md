# voice-interaction-failure-feedback Specification

## Purpose

TBD - created by archiving change refine-voice-interaction-foundation. Update Purpose after archive.

## Requirements

### Requirement: User-facing voice failure responses

The voice pipeline SHALL emit user-facing recovery feedback for recoverable STT, LLM, TTS, network, GPU pressure, and tool execution failures.

#### Scenario: STT timeout is reported

- **WHEN** transcription times out before a transcript is available
- **THEN** the user receives feedback asking them to speak again

#### Scenario: LLM timeout is reported

- **WHEN** LLM generation exceeds the configured response threshold
- **THEN** the user receives feedback that the assistant is still working or needs a retry

#### Scenario: TTS failure is reported

- **WHEN** TTS generation fails or stalls
- **THEN** the user receives a visible or audible fallback message instead of silence

#### Scenario: Tool failure is reported

- **WHEN** a desktop tool call fails or times out
- **THEN** the user receives a reason and a next-step choice such as retry, cancel, or choose another approach

### Requirement: Recoverable failures are logged with typed events

The system SHALL emit typed diagnostic events for recoverable voice pipeline failures so the debug harness can associate user-facing feedback with root-cause evidence.

#### Scenario: Failure event includes source

- **WHEN** a recoverable failure occurs
- **THEN** the emitted event identifies the failing source such as STT, LLM, TTS, network, GPU, or tool execution

#### Scenario: Failure event includes user message

- **WHEN** a recoverable failure event is emitted
- **THEN** the event includes the user-facing recovery message or a stable message key

### Requirement: No silent failure in active sessions

An active voice session SHALL NOT remain silent after a recoverable pipeline failure without emitting a user-facing voice event.

#### Scenario: Recoverable failure does not leave blank state

- **WHEN** a recoverable voice pipeline failure occurs during an active session
- **THEN** the desktop session receives an event that can be rendered as an error or recovery state
