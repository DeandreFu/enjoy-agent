## MODIFIED Requirements

### Requirement: Actionable voice session feedback

The desktop voice session SHALL pair runtime feedback with the next available user action when clarification, interruption, recoverable failure, or tool confirmation occurs.

#### Scenario: Recoverable failure occurs

- **WHEN** the agent emits a recoverable failure event
- **THEN** the desktop voice session displays the recovery message
- **AND** presents the retry or dismiss action associated with that failure class

#### Scenario: Tool activity updates

- **WHEN** a desktop tool starts, completes, fails, or awaits confirmation
- **THEN** the voice session records the event in the activity panel
- **AND** the conversation timeline receives only the speech-safe summary

### Requirement: Transcript confidence visibility

The desktop voice session SHALL make transcript confidence and segment detail inspectable without overwhelming the conversation timeline.

#### Scenario: Transcript has low confidence

- **WHEN** a transcript event includes low confidence or uncertain segments
- **THEN** the timeline marks the message as needing review
- **AND** the detail panel displays segment confidence for inspection
