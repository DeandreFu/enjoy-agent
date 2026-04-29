# voice-turn-taking-control Specification

## Purpose

TBD - created by archiving change refine-voice-interaction-foundation. Update Purpose after archive.

## Requirements

### Requirement: Holding state before execution

The agent SHALL enter a Holding state after speech end detection and before LLM planning when the user may continue speaking or the transcript appears incomplete.

#### Scenario: Hesitant utterance delays execution

- **WHEN** the user pauses during an incomplete command
- **THEN** the agent enters Holding state instead of invoking the LLM or desktop tools

#### Scenario: Complete utterance proceeds after hold window

- **WHEN** the user finishes a complete command and the hold window expires
- **THEN** the agent proceeds to transcription confidence evaluation and planning

### Requirement: Intent completion gate

The agent SHALL require enough intent information before desktop work begins, including an action and a target or scope for tool-oriented requests.

#### Scenario: Underspecified command asks follow-up

- **WHEN** the user says an underspecified command such as asking the agent to handle files without a target or action
- **THEN** the agent asks a follow-up question instead of executing a broad desktop tool call

#### Scenario: Specific command proceeds

- **WHEN** the user provides a command with action and scope
- **THEN** the agent may proceed after confidence and safety checks pass

### Requirement: Barge-in interruption

The voice session SHALL allow user speech during assistant TTS to interrupt the current assistant output.

#### Scenario: Energy detection pauses TTS

- **WHEN** user speech energy is detected during assistant TTS playback
- **THEN** the session quickly transitions toward Listening feedback and pauses or attenuates the current TTS output

#### Scenario: VAD confirmation cancels TTS

- **WHEN** VAD confirms user speech during assistant TTS playback
- **THEN** the current assistant output is cancelled
- **AND** the new user speech is processed as the next turn

### Requirement: Speech-shaped long results

The agent SHALL convert long or list-shaped tool results into concise spoken summaries while preserving full details for UI and logs.

#### Scenario: File list produces concise voice summary

- **WHEN** a desktop file-list tool returns more than five entries
- **THEN** the spoken response summarizes the count and a small set of relevant examples
- **AND** the full bounded result remains available to the desktop UI or diagnostic logs

#### Scenario: User asks for details

- **WHEN** the user asks to expand a summarized result
- **THEN** the agent provides the next bounded detail chunk rather than reading an unbounded list
