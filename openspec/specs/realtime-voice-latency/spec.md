# realtime-voice-latency Specification

## Purpose
TBD - created by archiving change improve-realtime-voice-latency. Update Purpose after archive.
## Requirements
### Requirement: User turn completion feedback

The desktop voice surface SHALL provide either visual or audible feedback within 200ms after the system receives a final user-turn boundary.

#### Scenario: User finishes speaking

- **WHEN** the renderer receives a `voice:user-state` event transitioning from `speaking` to a non-speaking state
- **THEN** the floating island shows a thinking/listening transition or plays a short confirmation cue within 200ms

### Requirement: Assistant speech start cue

The desktop voice surface SHALL play a short assistant-start cue within 50ms of receiving an assistant speaking state transition.

#### Scenario: Assistant starts speaking

- **WHEN** the renderer receives a `voice:agent-state` event transitioning into `speaking`
- **THEN** a short local cue begins within 50ms and does not block LiveKit audio playback

### Requirement: First audio milestone logging

The realtime voice stack SHALL record timing milestones for user speech end, first UI feedback, assistant speaking start, first TTS audio chunk, and first renderer audio playback.

#### Scenario: Debug run captures perceived latency

- **WHEN** a debug or benchmark run completes one voice turn
- **THEN** the logs include enough timestamps to calculate first-feedback latency and first-audio latency

### Requirement: Routine completion uses lightweight hints

The desktop voice surface SHALL avoid creating a separate Electron toast window for routine turn completion.

#### Scenario: Normal response finishes

- **WHEN** the assistant finishes speaking without an error or confirmation requirement
- **THEN** the floating island displays a lightweight in-window hint or orb state transition rather than opening a toast window

