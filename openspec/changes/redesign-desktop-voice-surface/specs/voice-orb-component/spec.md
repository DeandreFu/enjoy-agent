## MODIFIED Requirements

### Requirement: Multi-state voice orb

The VoiceOrb component SHALL render distinct accessible states for idle, listening, holding, thinking, speaking, interrupted, recovering, and error.

#### Scenario: Agent state changes

- **WHEN** the voice session receives a state event
- **THEN** VoiceOrb updates its visual state without changing its layout dimensions
- **AND** exposes an accessible label describing the current state

#### Scenario: Interruption is detected

- **WHEN** the agent emits an interruption event
- **THEN** VoiceOrb displays the interrupted state
- **AND** the state is also available as text outside color alone

### Requirement: Stable interaction affordance

The VoiceOrb component SHALL keep stable dimensions across hover, active, loading, and error states.

#### Scenario: Long state label is present

- **WHEN** the current state label is longer than the orb caption area
- **THEN** the text wraps or truncates within its container
- **AND** no neighboring controls shift position
