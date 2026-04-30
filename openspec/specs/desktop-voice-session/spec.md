# desktop-voice-session Specification

## Purpose

Defines the desktop voice session feedback contract: realtime voice events, local conversation persistence, runtime status, and error visibility for the Electron Voice Session screen.
## Requirements
### Requirement: Visible Voice Session Feedback

The desktop voice session MUST surface realtime feedback for user speech, agent state, agent replies, runtime errors, transcript confidence, clarification prompts, holding state, interruption state, and recoverable failure feedback. Within the orb window this feedback SHALL be limited to: orb state color, the latest 3 lines of live transcript, the current task label, an optional progress indicator, an Interrupt action, and inline tool confirmation. Detailed history, audit, and full transcript review SHALL be available only in the opt-in console window.

#### Scenario: Agent transcribes user speech (orb)

- **WHEN** the agent emits a final user transcript
- **THEN** the orb panel updates the live transcript region to show that line as one of the most recent 3 lines

#### Scenario: Agent changes state (orb)

- **WHEN** the agent enters listening, holding, clarifying, thinking, speaking, interrupted, or recovering states
- **THEN** the orb's color updates to the matching `--orb-*` token
- **AND** the panel's current-state label updates accordingly

#### Scenario: Agent encounters an error (orb)

- **WHEN** the agent emits a voice runtime error
- **THEN** the orb's color transitions to `--orb-error`
- **AND** the panel enters the `expanded-sticky` phase showing the error message and a Dismiss action

#### Scenario: Agent requests transcript clarification (orb)

- **WHEN** the agent emits a low-confidence clarification prompt
- **THEN** the panel enters the `expanded-sticky` phase showing the heard transcript and indicating execution is paused
- **AND** does not auto-collapse until the user issues an intent

#### Scenario: Agent reports recoverable failure (orb)

- **WHEN** the agent emits a recoverable failure event
- **THEN** the panel enters the `expanded-sticky` phase showing the recovery message
- **AND** the failure entry is recorded for retrieval in the console window

### Requirement: Local Conversation Persistence

The desktop voice session MUST save recent conversation messages locally and restore them on demand. The orb window SHALL NOT render the persisted conversation timeline; the console window SHALL be the only surface that displays history.

#### Scenario: Voice message is received

- **WHEN** a user or assistant voice message is received
- **THEN** the message is saved through the Electron store bridge under the key `voice-session:messages`

#### Scenario: Console window opens

- **WHEN** the console window mounts
- **THEN** previously saved local voice messages are read from `voice-session:messages` and rendered as a conversation timeline

#### Scenario: Orb window does not render history

- **WHEN** the orb window mounts
- **THEN** no React subtree reads `voice-session:messages`
- **AND** no conversation timeline is rendered inside the orb window

### Requirement: Inline tool confirmation in orb panel

The desktop voice session SHALL render `ToolConfirmationRequest` payloads inline inside the orb panel — never as a centered modal `Dialog`. Approve/Deny dispatches the existing `tool-confirmation:respond` IPC channel.

#### Scenario: Confirmation request received

- **WHEN** a `ToolConfirmationRequest` arrives
- **THEN** the island force-expands and renders the request inline in the panel

#### Scenario: Approve dispatches IPC

- **WHEN** the user clicks Allow on a pending confirmation
- **THEN** `tool-confirmation:respond` is invoked with `{ requestId, decision: "allow" }`

#### Scenario: Interrupt auto-denies pending confirmation

- **WHEN** the user clicks Interrupt while a `ToolConfirmationRequest` is pending
- **THEN** `tool-confirmation:respond` is invoked with `{ requestId, decision: "deny", reason: "user-interrupt" }` for that request

### Requirement: Hard-stop interrupt IPC

The desktop voice session SHALL expose an `island:interrupt` IPC channel that, when invoked, publishes a `voice:user-interrupt` data message to the LiveKit room and auto-denies in-flight tool confirmations.

#### Scenario: Interrupt while speaking

- **WHEN** `island:interrupt` is invoked while the agent is speaking
- **THEN** main publishes `voice:user-interrupt` to the room exactly once

#### Scenario: Interrupt with active tool confirmation

- **WHEN** `island:interrupt` is invoked with a pending tool confirmation
- **THEN** the pending confirmation is denied via the existing `tool-confirmation:respond` channel before the room data publish completes

