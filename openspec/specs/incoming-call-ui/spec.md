# incoming-call-ui Specification

## Purpose

TBD - created by archiving change desktop-voice-ui. Update Purpose after archive.

## Requirements

### Requirement: IncomingCall displays full-screen dark overlay with caller info

The IncomingCall page SHALL cover the full viewport with a dark background (`bg-zinc-950`) and display the caller's `fromUserId` using a shadcn `Avatar` (initials fallback) and a heading.

#### Scenario: Caller identity rendered

- **WHEN** `payload.fromUserId` is present
- **THEN** the page shows a `Avatar` with the first two letters of `fromUserId`, the full ID below as muted text, and heading "Incoming Bridge Call"

#### Scenario: Unknown caller rendered

- **WHEN** `payload.fromUserId` is empty or undefined
- **THEN** the `Avatar` shows "?" and the heading shows "Unknown Caller"

### Requirement: Animated pulsing ring around caller avatar

The IncomingCall page SHALL display a CSS animation (`animate-ping` via Tailwind) creating a pulsing ring around the `Avatar`, simulating a phone ring.

#### Scenario: Ring animates on mount

- **WHEN** the IncomingCall page renders
- **THEN** a pulsing ring using `animate-ping` is visible around the avatar and continues until accept or reject

### Requirement: Accept and Reject buttons use shadcn Button with correct variants

The page SHALL show two `Button` components: Accept (green, `bg-green-500 hover:bg-green-600 text-white`) and Reject (destructive, `variant="destructive"`).

#### Scenario: Accept calls acceptBridge and navigates to voice

- **WHEN** user clicks Accept
- **THEN** `window.electronAPI.acceptBridge(payload.sessionId)` is called, `onAccept()` callback fires, and the app navigates to `"voice"`

#### Scenario: Reject calls rejectBridge and navigates to dashboard

- **WHEN** user clicks Reject
- **THEN** `window.electronAPI.rejectBridge(payload.sessionId)` is called, `onReject()` callback fires, and the app navigates to `"dashboard"`

#### Scenario: Buttons disabled during loading

- **WHEN** an accept or reject action is in flight
- **THEN** both `Button` components are `disabled` and the active one shows a loading indicator
