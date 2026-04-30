# desktop-task-toast Specification

## Purpose
TBD - created by archiving change redesign-desktop-voice-floating-island. Update Purpose after archive.
## Requirements
### Requirement: Toast surface for task completion

The desktop app SHALL render task-completion notifications as a transient frameless transparent always-on-top no-focus `BrowserWindow` ("toast") of fixed size 360×72 pixels positioned just above the orb window. The toast SHALL auto-dismiss after 2500ms and SHALL also dismiss on click. The toast renderer SHALL run with `nodeIntegration: false`, `contextIsolation: true`, and a preload exposing only `toast:dismiss` and a typed read of its payload.

#### Scenario: Toast renders on completion

- **WHEN** main receives a `toast:show` IPC call with payload `{ title: string; detail?: string }`
- **THEN** a toast window is created above the orb showing the title and optional detail

#### Scenario: Toast auto-dismisses

- **WHEN** a toast has been visible for 2500ms
- **THEN** the toast window is destroyed

#### Scenario: Click dismisses toast and opens console

- **WHEN** the user clicks the toast body
- **THEN** the toast window is destroyed
- **AND** the console window is opened (creating it lazily if needed)

### Requirement: Toast debounce for chained tool calls

Intermediate tool completions SHALL NOT trigger toasts. A toast SHALL fire only on the _terminal_ user-visible task completion — defined as a `voice:speaking-finished` event with no further `voice:tool-started` event for at least 1500ms following.

#### Scenario: Chained tools produce one toast

- **WHEN** the agent runs three tools back-to-back and finishes speaking
- **THEN** exactly one toast is shown for the final completion

#### Scenario: Re-engagement within debounce cancels pending toast

- **WHEN** a `voice:tool-started` event arrives within 1500ms of the latest `voice:speaking-finished`
- **THEN** no toast is shown

