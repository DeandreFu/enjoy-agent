# voice-session-ui Specification

## Purpose

TBD - created by archiving change desktop-voice-ui. Update Purpose after archive.

## Requirements

### Requirement: VoiceSession page shows VoiceOrb in center

The VoiceSession page SHALL display the `VoiceOrb` component centered on screen, transitioning to `isActive={true}` when `connectionStatus === "connected"`.

#### Scenario: Orb is active when connected

- **WHEN** `connectionStatus === "connected"`
- **THEN** `<VoiceOrb isActive={true} />` renders with the pulsing ring animation

#### Scenario: Orb is inactive when connecting

- **WHEN** `connectionStatus === "connecting"`
- **THEN** `<VoiceOrb isActive={false} />` renders in static state with a `Skeleton` placeholder label "Connecting to AI…"

### Requirement: VoiceSession header shows connection status badge

The page header SHALL use shadcn `Badge` to show the current status and a `Tooltip` on the device ID, matching Dashboard header pattern.

#### Scenario: Header badge reflects connection status

- **WHEN** `connectionStatus` changes
- **THEN** the `Badge` text and variant update accordingly (idle → gray, connecting → yellow, connected → green)

### Requirement: Tool-call activity panel in sidebar

The right sidebar SHALL use shadcn `ScrollArea` to display the tool call log. Each entry SHALL use shadcn `Badge` for tool name and `Separator` between entries.

#### Scenario: Tool entries render with badges

- **WHEN** `getToolHistory()` returns entries
- **THEN** each entry shows a `Badge` with `tool_name`, a timestamp in `JetBrains Mono` font, and a red `Badge` variant `"destructive"` for errors

#### Scenario: Empty state shown when no tool calls

- **WHEN** no tool executions exist
- **THEN** the sidebar shows a `Skeleton` placeholder with text "Waiting for tool activity…"

### Requirement: Disconnect button in header

The VoiceSession header SHALL include a `Button` variant `"outline"` labeled "Disconnect" that calls `useDesktopSession.disconnect()` and navigates back to Dashboard.

#### Scenario: Disconnect navigates to dashboard

- **WHEN** the user clicks "Disconnect"
- **THEN** `disconnect()` is called and the app navigates to `"dashboard"`
