## ADDED Requirements

### Requirement: Floating island latency cues

The floating island SHALL provide non-blocking visual and audible cues for user turn completion and assistant speech start.

#### Scenario: User turn completion cue

- **WHEN** the renderer receives a user state transition out of `speaking`
- **THEN** the island transitions to thinking/listening feedback or plays a short cue without opening any modal, sheet, dialog, or toast window

#### Scenario: Assistant start cue

- **WHEN** the renderer receives an agent state transition into `speaking`
- **THEN** the renderer plays a very short cue before or alongside the first audible assistant speech

### Requirement: Lightweight routine completion feedback

Routine completion feedback SHALL remain inside the floating island surface and SHALL NOT steal focus.

#### Scenario: Assistant finishes a normal response

- **WHEN** the assistant transitions from `speaking` to `idle` and no tool or error follows
- **THEN** the user receives an in-window hint or orb state change, and no additional Electron `BrowserWindow` is created
