## MODIFIED Requirements

### Requirement: Visible Voice Session Feedback

The desktop voice session MUST show realtime feedback for user speech, agent state, agent replies, runtime metrics, runtime errors, transcript confidence, clarification prompts, holding state, interruption state, and recoverable failure feedback.

#### Scenario: Agent transcribes user speech

- **WHEN** the agent emits a final user transcript
- **THEN** the desktop voice screen displays it as a user conversation message
- **AND** records a runtime log entry for the transcript event

#### Scenario: Agent changes state

- **WHEN** the agent enters listening, holding, clarifying, thinking, speaking, interrupted, or recovering states
- **THEN** the desktop voice screen updates its live status text
- **AND** records the state change in the runtime log

#### Scenario: Agent encounters an error

- **WHEN** the agent emits a voice runtime error
- **THEN** the desktop voice screen displays an error log entry with the message

#### Scenario: Agent requests transcript clarification

- **WHEN** the agent emits a low-confidence transcript clarification prompt
- **THEN** the desktop voice screen displays the heard transcript and indicates that execution is paused pending confirmation or correction

#### Scenario: Agent reports recoverable failure

- **WHEN** the agent emits a recoverable failure event with a user-facing message
- **THEN** the desktop voice screen displays the recovery message and records the failure source in the runtime log
