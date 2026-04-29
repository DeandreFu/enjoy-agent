## ADDED Requirements

### Requirement: Policy-gated desktop tool execution

The desktop tool executor SHALL evaluate every tool call against a typed policy before running the tool.

#### Scenario: Known low-risk tool executes

- **WHEN** the agent requests a known read-only desktop tool
- **THEN** the executor runs the tool using its policy-defined output limits
- **AND** records the policy decision in the audit event

#### Scenario: Unknown tool is requested

- **WHEN** the agent requests a tool with no policy entry
- **THEN** the executor rejects the call before side effects occur
- **AND** returns a structured error to the agent and desktop UI

### Requirement: Explicit confirmation for high-risk tools

High-risk desktop tools SHALL require explicit user approval through the Electron contextBridge before execution.

#### Scenario: High-risk tool requires approval

- **WHEN** a high-risk tool call is received
- **THEN** Electron main creates a pending confirmation request
- **AND** the renderer receives the request through `window.electronAPI`

#### Scenario: User denies approval

- **WHEN** the user denies a pending high-risk tool call
- **THEN** the executor cancels the tool without running side effects
- **AND** emits an audit event with a denied decision

### Requirement: Bounded and redacted tool results

Desktop tool results SHALL include a concise speech summary and a bounded structured result for UI inspection.

#### Scenario: Tool returns large output

- **WHEN** a tool result exceeds its policy output budget
- **THEN** the speech summary is truncated to the policy limit
- **AND** the full result is capped with metadata indicating truncation

#### Scenario: Tool output contains sensitive values

- **WHEN** a tool result includes configured secret patterns
- **THEN** the executor redacts those values before emitting speech, UI, or audit payloads

### Requirement: Local audit trail for tool calls

The desktop app SHALL persist local audit entries for tool calls, decisions, failures, and confirmation outcomes.

#### Scenario: Tool call completes

- **WHEN** a desktop tool call finishes successfully
- **THEN** an audit entry records the tool name, risk level, decision, timestamp, duration, and bounded summary

#### Scenario: Tool call fails

- **WHEN** a desktop tool call throws an error
- **THEN** an audit entry records the failure class and safe message
- **AND** the app displays recoverable feedback instead of crashing
