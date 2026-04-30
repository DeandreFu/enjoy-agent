# desktop-floating-island Specification

## Purpose
TBD - created by archiving change redesign-desktop-voice-floating-island. Update Purpose after archive.
## Requirements
### Requirement: Floating-island window topology

The desktop app SHALL boot into a single frameless, transparent, always-on-top "orb" `BrowserWindow` of fixed size 360×360 pixels. The orb window SHALL run with `nodeIntegration: false`, `contextIsolation: true`, and a dedicated preload that exposes only the island IPC channels via `window.electronAPI` (contextBridge). A second "console" `BrowserWindow` SHALL be created lazily on user request (tray menu, hotkey, or toast click-through) and SHALL host history, audit, and settings. A third frameless transient "toast" window SHALL be created on demand for completion notifications.

#### Scenario: Orb window security flags

- **WHEN** the orb window is created
- **THEN** its `webPreferences` contains `nodeIntegration: false`, `contextIsolation: true`, and a `preload` path that exposes only `island:*`, `tool-confirmation:*`, and existing voice IPC channels

#### Scenario: Console window is lazy

- **WHEN** the app starts
- **THEN** no console `BrowserWindow` is created
- **AND** the console window is created only after a user-initiated action (tray menu item "Open console", `Ctrl+Shift+H` hotkey, or toast click-through)

#### Scenario: Orb window is frameless and transparent

- **WHEN** the orb window is created
- **THEN** `frame: false`, `transparent: true`, `alwaysOnTop: true`, and `resizable: false` are set
- **AND** the window is excluded from the OS taskbar where supported (`skipTaskbar: true`)

### Requirement: Orb window position persistence

The orb window's screen position SHALL be persisted across launches via the Electron store bridge under the key `island:position` (shape: `{ x: number; y: number }`). On boot, the saved position SHALL be applied if it places the window on a currently visible display; otherwise the window SHALL default to a corner of the primary display.

#### Scenario: Position is persisted on drag

- **WHEN** the user drags the orb window to a new position and releases
- **THEN** the new `{ x, y }` is written to `island:position` within 500ms

#### Scenario: Saved position is restored on next launch

- **WHEN** the app launches and a valid `island:position` exists for a visible display
- **THEN** the orb window opens at that position

#### Scenario: Off-screen position falls back to primary display

- **WHEN** the saved position would place the window outside all visible displays
- **THEN** the window opens at the bottom-right corner of the primary display

### Requirement: Island state machine

The orb window SHALL drive its visual phase from a pure-functional reducer in `src/lib/island-state.ts` accepting the current `VoiceSurfacePresentation`, the most recent user intent, and the elapsed idle time, and returning `{ phase: "collapsed" | "expanded" | "expanded-sticky"; opacity: number; autoCollapseAt: number | null }`. The reducer SHALL be the single source of truth for transitions and SHALL be covered by unit tests.

#### Scenario: Collapsed→expanded on listening

- **WHEN** the surface state transitions from `idle` to `listening`
- **THEN** the reducer returns `phase: "expanded"`

#### Scenario: Expanded→collapsed after 5s idle with no intent

- **WHEN** the surface state has been `idle` for 5000ms with no user intent
- **THEN** the reducer returns `phase: "collapsed"`

#### Scenario: Sticky-expanded for clarifying/recovering/tool

- **WHEN** the surface state is `clarifying`, `recovering`, or a `ToolConfirmationRequest` is pending
- **THEN** the reducer returns `phase: "expanded-sticky"` and `autoCollapseAt: null`

#### Scenario: Idle-fade opacity

- **WHEN** the surface state is `idle` and the elapsed idle time is ≥5000ms
- **THEN** the reducer returns `opacity: 0.3`

#### Scenario: Pointer-enter restores opacity

- **WHEN** the user emits a `pointer-enter` intent
- **THEN** the reducer returns `opacity: 1.0`

### Requirement: Island IPC channel registry

All island-related IPC channels SHALL be declared in a single typed registry in `electron/main/island.ipc.ts`, exposed via the orb preload as `window.electronAPI.island.*`. Payloads SHALL be validated with zod schemas in main before any side effect.

#### Scenario: Channel registry is typed

- **WHEN** the island preload is loaded
- **THEN** `window.electronAPI.island` exposes exactly: `expand()`, `collapse()`, `interrupt()`, `setPosition({ x, y })`, `openConsole()`, and `showToast(payload)`

#### Scenario: Invalid payload is rejected

- **WHEN** an `island:setPosition` payload fails zod validation in main
- **THEN** main returns an error to the caller and performs no side effect

### Requirement: Show/Hide hotkey

The desktop app SHALL register a global hotkey (default `Ctrl+Shift+Space`, configurable via settings) that toggles the orb window's visibility (show/hide).

#### Scenario: Hotkey toggles visibility

- **WHEN** the orb window is visible and the user presses the configured hotkey
- **THEN** the orb window hides

#### Scenario: Hotkey restores hidden orb

- **WHEN** the orb window is hidden and the user presses the configured hotkey
- **THEN** the orb window shows at its persisted position

### Requirement: Console window read-only of LiveKit

The console window SHALL NOT mount a LiveKit client. Its data sources SHALL be limited to read-only IPC (`history:get`, `audit:get`) plus the persisted `voice-session:messages` store.

#### Scenario: Console does not import livekit-client

- **WHEN** the console renderer bundle is built
- **THEN** no module from `livekit-client` is included in the console entry

#### Scenario: Console shows historical messages

- **WHEN** the console window mounts
- **THEN** it renders a conversation timeline read from `voice-session:messages`

