# voice-session-ui Specification

## Purpose

TBD - created by archiving change desktop-voice-ui. Update Purpose after archive.
## Requirements
### Requirement: VoiceSession surface renders as a floating island

The desktop voice session SHALL render as a small frameless transparent always-on-top window ("floating island") whose entire contents are a state-driven `VoiceOrb` (collapsed phase) or a dark-only 320px panel containing live transcript, current task/confirmation, and compact actions (expanded phase). It SHALL NOT render a multi-zone work surface, conversation timeline, transcript review accordion, or activity log inside the orb window.

#### Scenario: Collapsed phase shows only the orb

- **WHEN** the island is in the `collapsed` phase
- **THEN** the rendered tree contains the `VoiceOrb` component and no shadcn `Card`, `Sheet`, or `Dialog` components
- **AND** the orb is positioned in a corner of the window with no surrounding chrome

#### Scenario: Expanded phase shows minimal panel

- **WHEN** the island transitions to the `expanded` phase
- **THEN** a 320px-wide panel renders with a 44px header, compact transcript/connection/confirmation body, and a 44px-style action row
- **AND** no conversation timeline, transcript review accordion, recovery panel, or activity log appears in the panel

#### Scenario: Sticky-expanded phase for clarification, recovery, or tool confirmation

- **WHEN** the surface state is `clarifying`, `recovering`, or a `ToolConfirmationRequest` is pending
- **THEN** the island enters the `expanded-sticky` phase
- **AND** does not auto-collapse until the user acknowledges (approve, deny, dismiss, or interrupt)

### Requirement: Panel opens only on user intent or blocking confirmation

The island SHALL keep listening, thinking, and speaking as orb-only states until the user clicks the orb. A pending `ToolConfirmationRequest` SHALL still force `expanded-sticky` because it blocks the tool pipeline. The panel SHALL auto-collapse 8 seconds after user inactivity unless a confirmation is showing.

#### Scenario: Listening transition stays orb-only

- **WHEN** `surfaceState` transitions from `idle` to `listening`
- **THEN** the island remains in the `collapsed` phase and the orb changes to the listening visual state

#### Scenario: Idle return triggers auto-collapse after 8 seconds

- **WHEN** `surfaceState` returns to `idle` and the user issues no intent for 8000ms
- **THEN** the island returns to the `collapsed` phase

### Requirement: Interrupt action is a first-class control

The expanded panel SHALL include one Interrupt button while speaking or while a confirmation is pending. On click it invokes a single IPC channel `island:interrupt` that hard-stops the current agent utterance, auto-denies any in-flight tool confirmation, and transitions the surface state to `interrupted`.

#### Scenario: Interrupt during speaking

- **WHEN** the surface state is `speaking` and the user clicks Interrupt
- **THEN** `island:interrupt` is invoked exactly once
- **AND** any pending `ToolConfirmationRequest` is auto-denied
- **AND** the surface state transitions to `interrupted`

#### Scenario: Interrupt has accessible title

- **WHEN** the Interrupt button renders
- **THEN** the button title describes hard-stop semantics ("Stop the current response and any running tool")

### Requirement: Tool confirmation renders inline in the panel

When a `ToolConfirmationRequest` arrives, the island SHALL force-expand and render the confirmation block inline inside the panel — replacing the transcript area for the duration. It SHALL NOT open a centered shadcn `Dialog` for tool confirmation.

#### Scenario: Confirmation arrives while collapsed

- **WHEN** a `ToolConfirmationRequest` arrives and the island is `collapsed`
- **THEN** the island enters the `expanded-sticky` phase
- **AND** the panel renders the tool preview and Deny/Confirm buttons in place of the live transcript area

#### Scenario: Confirm/Deny dispatches IPC

- **WHEN** the user clicks Confirm or Deny
- **THEN** the existing `tool-confirmation:respond` IPC channel is invoked with the matching `requestId`
- **AND** the panel returns to its normal layout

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

