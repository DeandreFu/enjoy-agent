## ADDED Requirements

### Requirement: Role-based agent routing

The agent service SHALL route complex user work requests to specialist roles using a typed role registry.

#### Scenario: Simple request is received

- **WHEN** the user asks a request that the primary voice agent can answer directly
- **THEN** no specialist handoff is created
- **AND** the primary agent responds through the existing voice path

#### Scenario: Complex work request is received

- **WHEN** the user asks for work matching a registered specialist role
- **THEN** the coordinator creates a typed task envelope for that specialist
- **AND** emits an orchestration route-selected event

### Requirement: Observable handoff lifecycle

Multi-agent work SHALL emit structured events for handoff start, progress, completion, failure, and cancellation.

#### Scenario: Specialist work starts

- **WHEN** a specialist accepts a task envelope
- **THEN** the system emits a handoff-started event with task id, role, and summary

#### Scenario: Specialist work completes

- **WHEN** the specialist returns a result
- **THEN** the system emits a completed event with a bounded summary and structured result reference

### Requirement: User cancellation and recovery

Delegated work SHALL support user cancellation and recoverable failure feedback.

#### Scenario: User cancels delegated work

- **WHEN** the user cancels an active delegated task
- **THEN** the coordinator sends cancellation to the specialist
- **AND** emits a canceled event to the desktop UI

#### Scenario: Specialist fails recoverably

- **WHEN** a specialist task fails with a recoverable error
- **THEN** the coordinator emits a recoverable failure event
- **AND** presents the user with retry, continue, or stop options

### Requirement: Single user-facing conversation

The orchestration system SHALL keep one user-facing conversation even when multiple specialist agents participate internally.

#### Scenario: Multiple specialists contribute

- **WHEN** more than one specialist contributes to a work result
- **THEN** the primary voice agent summarizes the combined result
- **AND** the desktop activity panel shows the internal contributions separately
