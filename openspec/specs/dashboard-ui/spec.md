# dashboard-ui Specification

## Purpose

TBD - created by archiving change desktop-voice-ui. Update Purpose after archive.

## Requirements

### Requirement: Dashboard displays device status card

The Dashboard page SHALL render a shadcn `Card` displaying the device ID (from `useDesktopSession`), a connection `Badge`, and a Connect/Disconnect `Button`.

#### Scenario: Disconnected state shows Connect button

- **WHEN** `connectionStatus === "idle"` or `"error"`
- **THEN** the card shows a gray `Badge` with label "Disconnected" and a primary `Button` labeled "Connect"

#### Scenario: Connecting state shows loading indicator

- **WHEN** `connectionStatus === "connecting"`
- **THEN** the `Badge` shows "Connecting…" with a spinner; the `Button` is `disabled`

#### Scenario: Connected state shows active badge

- **WHEN** `connectionStatus === "connected"`
- **THEN** the `Badge` variant is `"secondary"` with a green dot and label "Connected to LiveKit"; the `Button` shows "Disconnect"

### Requirement: Connect button triggers auth-aware session start

Clicking "Connect" on the Dashboard SHALL read the stored `authToken` and call `useDesktopSession.connect(authToken)`.

#### Scenario: Connect initiates LiveKit join

- **WHEN** the user clicks "Connect" with a valid `authToken` in store
- **THEN** `useDesktopSession.connect(token)` is called, status transitions to `"connecting"`, then `"connected"` once the LiveKit room is joined

#### Scenario: Missing token redirects to login

- **WHEN** the user clicks "Connect" but no `authToken` is in store
- **THEN** the app navigates to `"login"`

### Requirement: Dashboard shows device ID and sign-out option

The Dashboard SHALL display the `deviceId` string in a `Tooltip` and provide a "Sign out" option in a `DropdownMenu` in the header.

#### Scenario: Device ID visible on hover

- **WHEN** the user hovers over the device icon in the header
- **THEN** a `Tooltip` displays the full `deviceId` string

#### Scenario: Sign out clears session

- **WHEN** the user selects "Sign out" from the dropdown
- **THEN** `signOut()` is called, the stored token is cleared, and the app navigates to `"login"`
