# speech-recognition-confidence Specification

## Purpose

TBD - created by archiving change refine-voice-interaction-foundation. Update Purpose after archive.

## Requirements

### Requirement: Dynamic recognition context

The system SHALL pass session-specific recognition context to the STT service so domain terms, workspace names, tool names, and mixed Chinese-English phrases are less likely to be misrecognized.

#### Scenario: Agent sends recognition context to STT

- **WHEN** a voice session submits audio for transcription
- **THEN** the STT request includes recognition context containing shared domain vocabulary and active session terms

#### Scenario: STT accepts missing recognition context

- **WHEN** a client submits audio without recognition context
- **THEN** the STT service still transcribes the request using its default behavior

### Requirement: Confidence metadata on transcripts

The STT service SHALL return transcript confidence metadata in addition to transcript text, including an aggregate confidence score and segment-level diagnostic metadata when available.

#### Scenario: Successful transcription includes confidence

- **WHEN** the STT service transcribes an audio file successfully
- **THEN** the response includes transcript text and a normalized confidence value

#### Scenario: Segment metadata is available

- **WHEN** the underlying STT engine returns segment diagnostics
- **THEN** the response includes segment metadata suitable for debugging low-confidence recognition

### Requirement: Low-confidence clarification gate

The agent service SHALL block LLM planning and desktop tool execution for low-confidence transcripts until the user confirms or corrects the transcript.

#### Scenario: Low-confidence transcript is not executed

- **WHEN** the agent receives a transcript below the configured confidence threshold
- **THEN** the agent emits a clarification prompt
- **AND** the agent does not invoke the LLM or desktop tools for that transcript

#### Scenario: User confirms low-confidence transcript

- **WHEN** the user confirms the clarification prompt
- **THEN** the agent may continue planning with the confirmed transcript

#### Scenario: User corrects low-confidence transcript

- **WHEN** the user provides a corrected transcript
- **THEN** the agent uses the corrected transcript for planning instead of the original low-confidence text

### Requirement: Mixed-language transcription support

The STT service SHALL support Chinese speech with embedded English technical terms without hardcoding a single language that degrades code-switching.

#### Scenario: Chinese-English utterance is transcribed

- **WHEN** the user says a mixed Chinese-English command containing domain vocabulary
- **THEN** the STT service preserves recognized English domain terms in the transcript where the model supports it
